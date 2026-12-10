import { Canvas, IText, Shadow, Textbox, type FabricObject } from "fabric";
import type { NewTextOptions } from "../model/types";
import { EDITOR_OBJECT_SERIALIZED_PROPERTIES } from "../model/constants";

function getTextObjectOptions(text: FabricObject) {
  return {
    ...text.toObject(),
    ...Object.fromEntries(
      EDITOR_OBJECT_SERIALIZED_PROPERTIES.map((property) => [property, text.get(property)]),
    ),
  };
}

function replaceTextObject(canvas: Canvas, original: FabricObject, replacement: FabricObject) {
  const index = canvas.getObjects().indexOf(original);
  canvas.remove(original);
  canvas.insertAt(index, replacement);
  canvas.setActiveObject(replacement);
  replacement.setCoords();
  canvas.requestRenderAll();
}

export function createTextObject(canvas: Canvas, options: NewTextOptions) {
  const isPositioned = options.position !== undefined;
  const value = options.value || "Your text here";
  const textOptions = {
    left: options.position?.left ?? canvas.getWidth() * 0.2,
    top: options.position?.top ?? canvas.getHeight() * 0.35,
    originX: isPositioned ? "center" as const : "left" as const,
    originY: isPositioned ? "center" as const : "top" as const,
    fontFamily: options.fontFamily,
    fontSize: options.fontSize,
    fill: options.color,
    stroke: options.outlineWidth > 0 ? options.outline : undefined,
    strokeWidth: options.outlineWidth,
    opacity: options.opacity / 100,
    shadow:
      options.shadow === "none"
        ? null
        : new Shadow({
            color: "rgba(12, 20, 17, 0.48)",
            blur: options.shadow === "soft" ? 12 : 3,
            offsetX: 2,
            offsetY: options.shadow === "soft" ? 5 : 3,
          }),
    editable: true,
    cornerColor: "#2c7660",
    transparentCorners: false,
    name: "Text",
  };
  const text = options.width === undefined
    ? new IText(value, textOptions)
    : new Textbox(value, { ...textOptions, width: options.width });
  canvas.add(text);
  canvas.setActiveObject(text);
  canvas.requestRenderAll();
  if (options.startEditing !== false) {
    text.enterEditing();
    text.selectAll();
  }
  return text;
}

export function wrapExistingText(canvas: Canvas, text: IText) {
  if (text instanceof Textbox) {
    const naturalWidth = text.calcTextWidth();
    if (
      text.get("name") !== "Text" ||
      text.get("textParentId") ||
      naturalWidth >= text.width * 0.75
    ) return text;

    const replacement = new IText(text.text, {
      ...getTextObjectOptions(text),
    } as ConstructorParameters<typeof IText>[1]);
    replaceTextObject(canvas, text, replacement);
    return replacement;
  } else {
    if (text.getScaledWidth() <= canvas.getWidth() * 0.8) return text;
    const width = (canvas.getWidth() * 0.8) / Math.max(0.01, Math.abs(text.scaleX ?? 1));
    const replacement = new Textbox(text.text, {
      ...getTextObjectOptions(text),
      width,
    } as ConstructorParameters<typeof Textbox>[1]);
    replaceTextObject(canvas, text, replacement);
    return replacement;
  }
}

export function createTextInsideShape(
  canvas: Canvas,
  shape: FabricObject,
  options: NewTextOptions,
) {
  const shapeId = String(
    shape.get("shapeId") ?? `shape-${crypto.randomUUID()}`,
  );
  shape.set("shapeId", shapeId);
  const width = Math.max(1, shape.getScaledWidth());
  const height = Math.max(1, shape.getScaledHeight());
  const center = shape.getCenterPoint();
  const text = createTextObject(canvas, {
    ...options,
    width: width * 0.84,
    position: {
      left: center.x,
      top: center.y,
    },
    startEditing: false,
  });
  text.set({
    textParentId: shapeId,
    textParentWidth: width,
    textParentHeight: height,
    lockMovementX: true,
    lockMovementY: true,
    lockScalingX: true,
    lockScalingY: true,
  });
  const fitScale = Math.min(
    1,
    (width * 0.84) / Math.max(1, text.width),
    (height * 0.68) / Math.max(1, text.height),
  );
  if (fitScale < 1) {
    text.set("fontSize", Math.max(0.1, options.fontSize * fitScale));
    text.initDimensions();
  }
  text.set("textParentFontSize", text.fontSize);
  text.setCoords();
  syncTextWithShape(canvas, shape);
  text.enterEditing();
  text.selectAll();
  return text;
}

export function syncTextWithShape(canvas: Canvas, shape: FabricObject) {
  const shapeId = shape.get("shapeId");
  if (!shapeId) return;

  const baseWidth = Math.max(
    1,
    Number(shape.get("textParentWidth") ?? shape.getScaledWidth()),
  );
  const baseHeight = Math.max(
    1,
    Number(shape.get("textParentHeight") ?? shape.getScaledHeight()),
  );
  const scale = Math.min(
    shape.getScaledWidth() / baseWidth,
    shape.getScaledHeight() / baseHeight,
  );
  const center = shape.getCenterPoint();
  for (const object of canvas.getObjects()) {
    if (!(object instanceof IText) || object.get("textParentId") !== shapeId)
      continue;
    const baseFontSize = Number(
      object.get("textParentFontSize") ?? object.fontSize,
    );
    object.set({
      left: center.x,
      top: center.y,
      originX: "center",
      originY: "center",
      fontSize: Math.max(1, baseFontSize * scale),
    });
    object.initDimensions();
    object.setCoords();
  }
  canvas.requestRenderAll();
}

export function syncParentShapeForText(canvas: Canvas, text: IText) {
  const shapeId = text.get("textParentId");
  if (!shapeId) return;
  const shape = canvas
    .getObjects()
    .find((object) => object.get("shapeId") === shapeId);
  if (!shape) return;

  const center = shape.getCenterPoint();
  text.set({
    left: center.x,
    top: center.y,
    originX: "center",
    originY: "center",
  });
  text.setCoords();
}

export function updateLinkedTextFontSize(
  canvas: Canvas,
  text: IText,
  fontSize: number,
) {
  text.set({ fontSize, textParentFontSize: fontSize });
  text.initDimensions();
  syncParentShapeForText(canvas, text);
}
