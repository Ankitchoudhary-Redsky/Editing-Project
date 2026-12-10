import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { after, before, test } from "node:test";
import { Server } from "socket.io";
import { io as createSocketClient } from "socket.io-client";
import { registerSocketHandlers } from "./socketHandlers.js";

let httpServer;
let socketServer;
let serverUrl;
const clients = [];

function waitForEvent(socket, eventName, predicate, timeoutMs = 2000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(eventName, handleEvent);
      reject(new Error(`Timed out waiting for ${eventName}`));
    }, timeoutMs);
    const handleEvent = (payload) => {
      if (!predicate(payload)) return;
      clearTimeout(timer);
      socket.off(eventName, handleEvent);
      resolve(payload);
    };
    socket.on(eventName, handleEvent);
  });
}

async function connectGuest(clientId) {
  const socket = createSocketClient(serverUrl, {
    autoConnect: false,
    transports: ["websocket"],
  });
  clients.push(socket);
  const connected = once(socket, "connect");
  socket.connect();
  await connected;
  return { socket, clientId };
}

before(async () => {
  httpServer = createServer();
  socketServer = new Server(httpServer, { cors: { origin: "*" } });
  registerSocketHandlers(socketServer);
  await new Promise((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
  serverUrl = `http://127.0.0.1:${httpServer.address().port}`;
});

after(async () => {
  for (const client of clients) client.disconnect();
  await new Promise((resolve) => socketServer.close(resolve));
});

test("rooms isolate operations, deduplicate IDs, and remove disconnected guests", async () => {
  const [first, second, isolated] = await Promise.all([
    connectGuest("guest-client-a"),
    connectGuest("guest-client-b"),
    connectGuest("guest-client-c"),
  ]);
  const sharedDocumentId = "document-shared-123";
  const otherDocumentId = "document-other-456";
  const usersJoined = waitForEvent(
    second.socket,
    "document:users",
    (message) =>
      message.documentId === sharedDocumentId && message.users.length === 2,
  );

  first.socket.emit("document:join", {
    documentId: sharedDocumentId,
    clientId: first.clientId,
  });
  second.socket.emit("document:join", {
    documentId: sharedDocumentId,
    clientId: second.clientId,
  });
  isolated.socket.emit("document:join", {
    documentId: otherDocumentId,
    clientId: isolated.clientId,
  });
  await usersJoined;

  const received = [];
  const isolatedReceived = [];
  second.socket.on("canvas:operation", (operation) => received.push(operation));
  isolated.socket.on("canvas:operation", (operation) =>
    isolatedReceived.push(operation),
  );
  const operationReceived = waitForEvent(
    second.socket,
    "canvas:operation",
    (operation) => operation.operationId === "operation-deduplicate-1",
  );
  const operation = {
    operationId: "operation-deduplicate-1",
    documentId: sharedDocumentId,
    clientId: first.clientId,
    action: "add",
    objectId: "object-1",
    object: { type: "rect" },
    timestamp: new Date().toISOString(),
  };
  first.socket.emit("canvas:operation", operation);
  first.socket.emit("canvas:operation", operation);
  await operationReceived;
  await new Promise((resolve) => setTimeout(resolve, 40));
  assert.equal(received.length, 1);
  assert.equal(isolatedReceived.length, 0);

  const usersLeft = waitForEvent(
    first.socket,
    "document:users",
    (message) =>
      message.documentId === sharedDocumentId && message.users.length === 1,
  );
  second.socket.disconnect();
  await usersLeft;
});

test("document replacement notices reach only clients in the joined page room", async () => {
  const [first, second, isolated] = await Promise.all([
    connectGuest("guest-replace-a"),
    connectGuest("guest-replace-b"),
    connectGuest("guest-replace-c"),
  ]);
  const pageDocumentId = "page-replace-123";
  const bothJoined = waitForEvent(
    second.socket,
    "document:users",
    (message) => message.documentId === pageDocumentId && message.users.length === 2,
  );
  first.socket.emit("document:join", {
    documentId: pageDocumentId,
    clientId: first.clientId,
  });
  second.socket.emit("document:join", {
    documentId: pageDocumentId,
    clientId: second.clientId,
  });
  isolated.socket.emit("document:join", {
    documentId: "page-other-456",
    clientId: isolated.clientId,
  });
  await bothJoined;

  const received = waitForEvent(
    second.socket,
    "document:replaced",
    (message) => message.documentId === pageDocumentId,
  );
  const isolatedReceived = [];
  isolated.socket.on("document:replaced", (message) => isolatedReceived.push(message));
  first.socket.emit("document:replaced", {
    documentId: pageDocumentId,
    clientId: first.clientId,
  });

  await received;
  await new Promise((resolve) => setTimeout(resolve, 40));
  assert.equal(isolatedReceived.length, 0);
});

test("workspace ordering broadcasts only to workspace members", async () => {
  const [first, second, isolated] = await Promise.all([
    connectGuest("guest-workspace-order-a"),
    connectGuest("guest-workspace-order-b"),
    connectGuest("guest-workspace-order-c"),
  ]);
  const workspaceId = "workspace-order-123";
  const joinWorkspace = (guest, targetWorkspaceId) => new Promise((resolve) => {
    guest.socket.emit("workspace:join", {
      workspaceId: targetWorkspaceId,
      clientId: guest.clientId,
    }, resolve);
  });
  await Promise.all([
    joinWorkspace(first, workspaceId),
    joinWorkspace(second, workspaceId),
    joinWorkspace(isolated, "workspace-other-456"),
  ]);

  const received = waitForEvent(second.socket, "workspace:page-order", (message) => message.workspaceId === workspaceId);
  const isolatedMessages = [];
  isolated.socket.on("workspace:page-order", (message) => isolatedMessages.push(message));
  first.socket.emit("workspace:page-order", {
    workspaceId,
    clientId: first.clientId,
    documentIds: ["page-b", "page-root", "page-a"],
  });
  const message = await received;
  assert.deepEqual(message.documentIds, ["page-b", "page-root", "page-a"]);
  await new Promise((resolve) => setTimeout(resolve, 40));
  assert.equal(isolatedMessages.length, 0);
})

test("workspace page changes reach peers viewing another page", async () => {
  const [first, second] = await Promise.all([
    connectGuest("guest-workspace-page-a"),
    connectGuest("guest-workspace-page-b"),
  ]);
  const workspaceId = "workspace-page-change-123";
  const joinWorkspace = (guest) => new Promise((resolve) => {
    guest.socket.emit("workspace:join", { workspaceId, clientId: guest.clientId }, resolve);
  });
  await Promise.all([joinWorkspace(first), joinWorkspace(second)]);
  const changed = waitForEvent(second.socket, "workspace:page-changed", (message) => message.documentId === "inactive-page-123");
  first.socket.emit("workspace:page-changed", {
    workspaceId,
    clientId: first.clientId,
    documentId: "inactive-page-123",
  });
  assert.equal((await changed).workspaceId, workspaceId);
})

test("workspace page deletions reach peers but not other workspaces", async () => {
  const [first, second, isolated] = await Promise.all([
    connectGuest("guest-workspace-delete-a"),
    connectGuest("guest-workspace-delete-b"),
    connectGuest("guest-workspace-delete-c"),
  ]);
  const workspaceId = "workspace-delete-123";
  const joinWorkspace = (guest, targetWorkspaceId) => new Promise((resolve) => {
    guest.socket.emit("workspace:join", {
      workspaceId: targetWorkspaceId,
      clientId: guest.clientId,
    }, resolve);
  });
  await Promise.all([
    joinWorkspace(first, workspaceId),
    joinWorkspace(second, workspaceId),
    joinWorkspace(isolated, "workspace-delete-other-456"),
  ]);

  const deleted = waitForEvent(
    second.socket,
    "workspace:page-deleted",
    (message) => message.documentId === "deleted-page-123",
  );
  const isolatedMessages = [];
  isolated.socket.on("workspace:page-deleted", (message) => isolatedMessages.push(message));
  first.socket.emit("workspace:page-deleted", {
    workspaceId,
    clientId: first.clientId,
    documentId: "deleted-page-123",
  });

  assert.equal((await deleted).workspaceId, workspaceId);
  await new Promise((resolve) => setTimeout(resolve, 40));
  assert.equal(isolatedMessages.length, 0);
})
