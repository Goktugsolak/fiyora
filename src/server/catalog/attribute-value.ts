// Pure conversion of a raw admin input into a typed ProductAttributeValue (no I/O).
// Numbers are expected in the attribute's canonical unit; unit conversion of free-form
// supplier text is the normalization engine's job (Phase 7).
import Decimal from "decimal.js";

export type AttributeDefinition = {
  key: string;
  dataType: "NUMBER" | "TEXT" | "BOOLEAN" | "ENUM";
  canonicalUnit: string | null;
  allowedValues: unknown;
};

export type TypedAttributeValue = {
  valueNumber: string | null;
  valueText: string | null;
  valueBool: boolean | null;
  displayValue: string;
};

export type AttributeValueResult = { ok: true; value: TypedAttributeValue } | { ok: false; error: string };

const NUMBER_PATTERN = /^-?\d{1,10}(\.\d{1,4})?$/;

function formatNumber(d: Decimal): string {
  // Turkish decimal comma, no trailing zeros ("15,6", "16").
  return d.toFixed().replace(".", ",");
}

export function toTypedAttributeValue(
  def: AttributeDefinition,
  raw: string | number | boolean,
): AttributeValueResult {
  switch (def.dataType) {
    case "NUMBER": {
      const text =
        typeof raw === "number" ? String(raw) : typeof raw === "string" ? raw.trim().replace(",", ".") : "";
      if (!NUMBER_PATTERN.test(text)) return { ok: false, error: "validation.attributeNumber" };
      const d = new Decimal(text);
      if (d.isNegative()) return { ok: false, error: "validation.attributeNumber" };
      const unit = def.canonicalUnit ? ` ${def.canonicalUnit}` : "";
      return {
        ok: true,
        value: {
          valueNumber: d.toFixed(),
          valueText: null,
          valueBool: null,
          displayValue: `${formatNumber(d)}${unit}`,
        },
      };
    }
    case "BOOLEAN": {
      const b = typeof raw === "boolean" ? raw : raw === "true" ? true : raw === "false" ? false : undefined;
      if (b === undefined) return { ok: false, error: "validation.attributeBoolean" };
      return {
        ok: true,
        value: { valueNumber: null, valueText: null, valueBool: b, displayValue: b ? "Var" : "Yok" },
      };
    }
    case "ENUM": {
      const allowed = Array.isArray(def.allowedValues)
        ? def.allowedValues.filter((v) => typeof v === "string")
        : [];
      const text = String(raw).trim();
      if (!allowed.includes(text)) return { ok: false, error: "validation.attributeEnum" };
      return { ok: true, value: { valueNumber: null, valueText: text, valueBool: null, displayValue: text } };
    }
    case "TEXT": {
      const text = String(raw).trim();
      if (text.length === 0 || text.length > 200) return { ok: false, error: "validation.attributeText" };
      return { ok: true, value: { valueNumber: null, valueText: text, valueBool: null, displayValue: text } };
    }
  }
}
