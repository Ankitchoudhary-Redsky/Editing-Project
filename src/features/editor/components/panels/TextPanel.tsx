import { useState } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Italic,
  Plus,
} from "lucide-react";
import { useEditor } from "../../EditorContext";
import { textFontFamilies } from "../../model/constants";
import type { TextDesignOptions } from "../../model/types";
const textDesigns: Array<{
  name: string;
  sample: string;
  design: TextDesignOptions;
}> = [
  {
    name: "Happy Birthday",
    sample: "HAPPY BIRTHDAY",
    design: {
      value: "Happy Birthday!",
      fontFamily: "Arial",
      fontSize: 160,
      color: "#fff4d6",
      fontWeight: "bold",
      outline: "#d94f73",
      outlineWidth: 2,
      textAlign: "center",
      shadow: "strong",
    },
  },
  {
    name: "Let's Celebrate",
    sample: "Celebrate!",
    design: {
      value: "Let's Celebrate!",
      fontFamily: "Georgia",
      fontSize: 160,
      color: "#f6c85f",
      fontStyle: "italic",
      textAlign: "center",
      shadow: "soft",
    },
  },
  {
    name: "Party Time",
    sample: "PARTY TIME!",
    design: {
      value: "Party Time!",
      fontFamily: "Arial",
      fontSize: 160,
      color: "#ff78a6",
      fontWeight: "bold",
      outline: "#632c66",
      outlineWidth: 2,
      textAlign: "center",
      shadow: "strong",
    },
  },
  {
    name: "Make a Wish",
    sample: "Make a Wish",
    design: {
      value: "Make a Wish",
      fontFamily: "Georgia",
      fontSize: 150,
      color: "#fff7e8",
      fontStyle: "italic",
      textAlign: "center",
      shadow: "soft",
    },
  },
  {
    name: "Bold headline",
    sample: "HEADLINE",
    design: {
      value: "HEADLINE",
      fontFamily: "Arial",
      fontSize: 160,
      color: "#ffffff",
      fontWeight: "bold",
      textAlign: "center",
      shadow: "strong",
    },
  },
  {
    name: "Elegant",
    sample: "Elegant",
    design: {
      value: "Elegant",
      fontFamily: "Georgia",
      fontSize: 140,
      color: "#f5e6c8",
      fontStyle: "italic",
      textAlign: "center",
      shadow: "soft",
    },
  },
  {
    name: "Poster",
    sample: "POSTER",
    design: {
      value: "POSTER",
      fontFamily: "Arial",
      fontSize: 180,
      color: "#f6bd4b",
      fontWeight: "bold",
      outline: "#38261b",
      outlineWidth: 2,
      textAlign: "center",
      shadow: "strong",
    },
  },
  {
    name: "Neon",
    sample: "Neon",
    design: {
      value: "Neon",
      fontFamily: "Verdana",
      fontSize: 140,
      color: "#ff68c8",
      fontWeight: "bold",
      outline: "#752455",
      outlineWidth: 1,
      shadow: "strong",
    },
  },
  {
    name: "Caption label",
    sample: "CAPTION",
    design: {
      value: "CAPTION",
      fontFamily: "Arial",
      fontSize: 150,
      color: "#ffffff",
      fontWeight: "bold",
      backgroundColor: "#245a4a",
      textAlign: "center",
    },
  },
  {
    name: "Soft note",
    sample: "a little note",
    design: {
      value: "a little note",
      fontFamily: "Georgia",
      fontSize: 140,
      color: "#ffffff",
      fontStyle: "italic",
      shadow: "soft",
    },
  },
];

export function TextPanel() {
  const { canvas, text } = useEditor();
  const [showAllDesigns, setShowAllDesigns] = useState(false);
  return (
    <div className="panel-content">
      <fieldset className="panel-control-group" disabled={!canvas.hasDocument}>
        <button
          className="primary-button full-button"
          onClick={() => text.add()}
        >
          <Plus size={16} /> Add a text box
        </button>
        <section
          className="text-design-section"
          aria-label="Ready-made text designs"
        >
          <span className="field-label">Ready-made designs</span>
          <div className="text-design-grid">
            {textDesigns.slice(0, showAllDesigns ? textDesigns.length : 4).map(({ name, sample, design }) => (
              <button
                key={name}
                type="button"
                className="text-design-card"
                onClick={() => text.add(design)}
                title={`Add ${name} text`}
              >
                <span
                  className="text-design-preview"
                  style={{
                    backgroundColor: design.backgroundColor ?? "transparent",
                    color: design.color,
                    fontFamily: design.fontFamily,
                    fontWeight: design.fontWeight,
                    fontStyle: design.fontStyle,
                    textAlign: design.textAlign,
                    WebkitTextStroke: design.outlineWidth
                      ? `${Math.min(design.outlineWidth, 1)}px ${design.outline}`
                      : undefined,
                    textShadow: design.shadow
                      ? "0 2px 5px rgba(0, 0, 0, .35)"
                      : undefined,
                  }}
                >
                  {sample}
                </span>
                <span className="text-design-name">{name}</span>
              </button>
            ))}
          </div>
          <button
            className="secondary-button full-button see-more-button"
            type="button"
            aria-expanded={showAllDesigns}
            onClick={() => setShowAllDesigns((expanded) => !expanded)}
          >
            {showAllDesigns ? "See less" : "See all"}
          </button>
        </section>
        {text.selected && (
          <div className="control-section">
            <label className="field-label">
              Text
              <textarea
                rows={3}
                value={text.selected.text ?? text.value}
                onChange={(event) => text.update("text", event.target.value)}
              />
            </label>
          </div>
        )}
        <div className="control-section">
          <span className="field-label">Font</span>
          <select
            value={text.selected?.fontFamily ?? text.fontFamily}
            onChange={(event) => {
              text.setFontFamily(event.target.value);
              text.update("fontFamily", event.target.value);
            }}
          >
            {textFontFamilies.map((family) => (
              <option key={family}>{family}</option>
            ))}
          </select>
        </div>
        <div className="dimensions-fields">
          <label className="field-label">
            Size
            <input
              type="number"
              min="8"
              max="400"
              value={text.selected?.fontSize ?? text.fontSize}
              onChange={(event) => {
                const value = Number(event.target.value);
                text.setFontSize(value);
                text.update("fontSize", value);
              }}
            />
          </label>
          <label className="field-label color-field">
            Color
            <input
              type="color"
              value={
                text.selected && typeof text.selected.fill === "string"
                  ? text.selected.fill
                  : text.color
              }
              onChange={(event) => {
                text.setColor(event.target.value);
                text.update("fill", event.target.value);
              }}
            />
          </label>
        </div>
        <label className="field-label color-field">
          Text background
          <input
            type="color"
            value={
              text.selected &&
              typeof text.selected.backgroundColor === "string" &&
              text.selected.backgroundColor !== ""
                ? text.selected.backgroundColor
                : text.background
            }
            onChange={(event) => {
              text.setBackground(event.target.value);
              text.update("backgroundColor", event.target.value);
            }}
          />
        </label>
        <div className="dimensions-fields">
          <label className="field-label color-field">
            Outline
            <input
              type="color"
              value={
                text.selected && typeof text.selected.stroke === "string"
                  ? text.selected.stroke
                  : text.outline
              }
              onChange={(event) => {
                text.setOutline(event.target.value);
                text.update("stroke", event.target.value);
              }}
            />
          </label>
          <label className="field-label">
            Outline width
            <input
              type="number"
              min="0"
              max="24"
              value={text.selected?.strokeWidth ?? text.outlineWidth}
              onChange={(event) => {
                const value = Number(event.target.value);
                text.setOutlineWidth(value);
                text.update("strokeWidth", value);
              }}
            />
          </label>
        </div>
        <label className="field-label">
          Shadow
          <select
            value={
              text.selected?.shadow
                ? text.shadow === "none"
                  ? "soft"
                  : text.shadow
                : text.shadow
            }
            onChange={(event) => {
              text.setShadow(event.target.value);
              text.update("shadow", event.target.value);
            }}
          >
            <option value="none">None</option>
            <option value="soft">Soft</option>
            <option value="strong">Strong</option>
          </select>
        </label>
        {text.selected && (
          <label className="field-label">
            Animation
            <select
              value={String(text.selected.get("textAnimation") ?? "none")}
              onChange={(event) =>
                text.update("textAnimation", event.target.value)
              }
            >
              <option value="none">None</option>
              <optgroup label="Loop">
                <option value="fade">Fade</option>
                <option value="pulse">Pulse</option>
                <option value="bounce">Bounce</option>
              </optgroup>
              <optgroup label="Enter">
                <option value="typewriter">Typewriter</option>
                <option value="from-top">From top</option>
                <option value="from-bottom">From bottom</option>
                <option value="from-left">From left</option>
                <option value="from-right">From right</option>
              </optgroup>
            </select>
          </label>
        )}
        <div className="format-toolbar">
          <button
            title="Bold"
            className={text.selected?.fontWeight === "bold" ? "pressed" : ""}
            onClick={() =>
              text.update(
                "fontWeight",
                text.selected?.fontWeight === "bold" ? "normal" : "bold",
              )
            }
          >
            <Bold size={16} />
          </button>
          <button
            title="Italic"
            className={text.selected?.fontStyle === "italic" ? "pressed" : ""}
            onClick={() =>
              text.update(
                "fontStyle",
                text.selected?.fontStyle === "italic" ? "normal" : "italic",
              )
            }
          >
            <Italic size={16} />
          </button>
          <span />
          <button
            title="Align left"
            onClick={() => text.update("textAlign", "left")}
          >
            <AlignLeft size={16} />
          </button>
          <button
            title="Align center"
            onClick={() => text.update("textAlign", "center")}
          >
            <AlignCenter size={16} />
          </button>
          <button
            title="Align right"
            onClick={() => text.update("textAlign", "right")}
          >
            <AlignRight size={16} />
          </button>
        </div>
        <label className="range-field">
          <span>
            Opacity{" "}
            <b>
              {text.selected
                ? Math.round(text.selected.opacity * 100)
                : text.opacity}
              %
            </b>
          </span>
          <input
            type="range"
            min="0"
            max="100"
            value={
              text.selected
                ? Math.round(text.selected.opacity * 100)
                : text.opacity
            }
            onChange={(event) => {
              const value = Number(event.target.value);
              text.setOpacity(value);
              text.update("opacity", value / 100);
            }}
          />
        </label>
      </fieldset>
      <p className="panel-note">
        Double-click a text object to edit its contents on the canvas.
      </p>
    </div>
  );
}
