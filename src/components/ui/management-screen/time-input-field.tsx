"use client";

import { useState, type ChangeEvent, type ComponentProps } from "react";
import { TimePickerField } from "./time-picker-field";

/**
 * Field-compatible adapter for `type="time"`: the typed clock with the hour and minute lists instead of the browser's own time input, so
 * clicking the label text lands in the field like it does for dates. The value is "HH:mm"; a value that arrives with seconds ("11:30:45") shows
 * as "11:30" and keeps its seconds until a different time is chosen. An empty value is allowed unless `required`.
 */
export function TimeInputField({ label, ...props }: ComponentProps<"input"> & { label: string }) {
  const [local, setLocal] = useState(String(props.defaultValue ?? ""));
  const value = props.value === undefined ? local : String(props.value ?? "");
  const shown = /^\d{2}:\d{2}:\d{2}$/.test(value) ? value.slice(0, 5) : value;
  // The label wraps the whole field, so its first control (the typed clock) takes the click.
  return <label className="block text-xs font-medium text-text-muted">{label}
    <TimePickerField label={label} value={shown} disabled={props.disabled} allowClear={!props.required} className="mt-1" onChange={(next) => {
      if (next && next === shown) return;
      setLocal(next);
      const target = { value: next, name: props.name ?? "", id: props.id ?? "", type: "time" };
      props.onChange?.({ target, currentTarget: target } as ChangeEvent<HTMLInputElement>);
    }} />
  </label>;
}
