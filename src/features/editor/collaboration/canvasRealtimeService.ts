import type { Socket } from "socket.io-client";

export type CanvasOperation = {
  operationId: string;
  documentId: string;
  clientId: string;
  action: "add" | "update" | "remove";
  objectId: string;
  object?: Record<string, unknown>;
  stackIndex?: number;
  timestamp: string;
};

export type CanvasDocumentReplacement = {
  documentId: string;
  clientId: string;
};

export type WorkspacePageOrderMessage = {
  workspaceId: string;
  documentIds: string[];
  clientId: string;
};

export type WorkspacePageChangedMessage = {
  workspaceId: string;
  documentId: string;
  clientId: string;
};

export type WorkspacePageAddedMessage = WorkspacePageChangedMessage & {
  name: string;
  imageUrl: string;
};

export type WorkspacePageDeletedMessage = {
  workspaceId: string;
  documentId: string;
  clientId: string;
};

export function joinDocumentRoom(
  socket: Socket,
  documentId: string,
  clientId: string,
) {
  socket.emit("document:join", { documentId, clientId });
}

export function leaveDocumentRoom(
  socket: Socket,
  documentId: string,
  clientId: string,
) {
  socket.emit("document:leave", { documentId, clientId });
}

export function joinWorkspaceRoom(socket: Socket, workspaceId: string, clientId: string) {
  socket.emit("workspace:join", { workspaceId, clientId });
}

export function leaveWorkspaceRoom(socket: Socket, workspaceId: string, clientId: string) {
  socket.emit("workspace:leave", { workspaceId, clientId });
}

export function publishWorkspacePageOrder(socket: Socket, message: WorkspacePageOrderMessage) {
  socket.emit("workspace:page-order", message);
}

export function publishWorkspacePageChanged(socket: Socket, message: WorkspacePageChangedMessage) {
  socket.emit("workspace:page-changed", message);
}

export function publishWorkspacePageAdded(socket: Socket, message: WorkspacePageAddedMessage) {
  socket.emit("workspace:page-added", message);
}

export function publishWorkspacePageDeleted(socket: Socket, message: WorkspacePageDeletedMessage) {
  socket.emit("workspace:page-deleted", message);
}

export function sendCanvasOperation(
  socket: Socket,
  operation: CanvasOperation,
) {
  socket.emit("canvas:operation", operation);
}

export function notifyCanvasDocumentReplaced(
  socket: Socket,
  message: CanvasDocumentReplacement,
) {
  socket.emit("document:replaced", message);
}
