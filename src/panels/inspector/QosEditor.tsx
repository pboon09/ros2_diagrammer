import {
  QOS_PRESET_NAMES,
  effectiveQos,
  matchedPreset,
  qosDepthError,
  qosDescription,
  qosFromPreset,
} from "../../model/qos.js";
import { type QosPreset, type QosProfile } from "../../model/types.js";
import { PropRow, Segmented } from "../../components/primitives.tsx";

const QOS_LABEL: Record<QosPreset, string> = {
  default: "Default",
  sensor_data: "Sensor data",
  services_default: "Services default",
  parameters: "Parameters",
  system_default: "System default",
  custom: "Custom",
};

export function QosEditor({ qos, onChange }: { qos: QosProfile | undefined; onChange: (next: QosProfile) => void }) {
  const current = qos ?? effectiveQos({});
  const set = (patch: Partial<QosProfile>) => {
    const next = { ...current, ...patch };
    next.preset = matchedPreset(next) === current.preset ? current.preset : (matchedPreset(next) ?? "custom");
    onChange(next);
  };
  const depthError = qosDepthError(current);
  return (
    <>
      <PropRow label="QoS" title={qosDescription(current)}>
        <select
          className="field"
          aria-label="QoS preset"
          value={current.preset}
          onChange={(event) => onChange(qosFromPreset(event.target.value as QosPreset))}
        >
          {QOS_PRESET_NAMES.map((name) => (
            <option key={name} value={name}>
              {QOS_LABEL[name]}
            </option>
          ))}
        </select>
      </PropRow>
      <PropRow label="Reliability">
        <Segmented
          label="Reliability"
          value={current.reliability}
          onChange={(reliability) => set({ reliability })}
          options={[
            { value: "reliable", label: "Reliable" },
            { value: "best_effort", label: "Best effort" },
          ]}
        />
      </PropRow>
      <PropRow label="Durability">
        <Segmented
          label="Durability"
          value={current.durability}
          onChange={(durability) => set({ durability })}
          options={[
            { value: "volatile", label: "Volatile" },
            { value: "transient_local", label: "Transient" },
          ]}
        />
      </PropRow>
      <PropRow label="History">
        <select
          className="field"
          aria-label="History"
          value={current.history}
          onChange={(event) => set({ history: event.target.value as QosProfile["history"] })}
        >
          <option value="keep_last">Last N</option>
          <option value="keep_all">All</option>
        </select>
        <input
          className={`field${depthError ? " is-invalid" : ""}`}
          type="number"
          min={1}
          aria-label="Depth"
          title={depthError ?? "Queue depth"}
          style={{ width: 72, flex: "0 0 72px" }}
          disabled={current.history === "keep_all"}
          value={current.depth}
          onChange={(event) => set({ depth: Number(event.target.value) })}
        />
      </PropRow>
      {depthError && <span className="field-error mb-2">{depthError}</span>}
    </>
  );
}
