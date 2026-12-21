import { Modal } from "../components/primitives.tsx";

export function AboutDialog({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="ROS2 Diagrammer" onClose={onClose}>
      <p className="muted" style={{ lineHeight: 1.6 }}>
        Draw ROS 2 node graphs: topics, services, actions, QoS, parameters and remappings. Export them as figures,
        Markdown, or a colcon workspace that builds. Everything stays in this browser.
      </p>
      <p className="muted mt-3" style={{ fontSize: 12 }}>
        Built with React Flow, Radix UI and IBM Carbon icons. MIT licensed.
      </p>
    </Modal>
  );
}
