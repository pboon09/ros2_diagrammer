import { useDocumentStore } from "../../store/documentStore.js";
import { PropRow, Section, Segmented } from "../../components/primitives.tsx";
import { nameError } from "../../validate/validate.js";
import { Field, Notes, Actions } from "./fields.tsx";

export function PackageProperties({ id }: { id: string }) {
  const pkg = useDocumentStore((s) => s.doc.packages.find((p) => p.id === id))!;
  const updatePackage = useDocumentStore((s) => s.updatePackage);
  return (
    <>
      <Section title="Package">
        <Field label="Name" value={pkg.name} mono validate={(v) => nameError("token", v)} onCommit={(name) => updatePackage(id, { name })} />
        <Field
          label="Namespace"
          title="Every node in the package inherits this unless it overrides it."
          value={pkg.namespace}
          mono
          placeholder="/"
          validate={(v) => nameError("namespace", v)}
          onCommit={(namespace) => updatePackage(id, { namespace })}
        />
        <PropRow label="Kind">
          <Segmented
            label="Kind"
            value={pkg.kind}
            onChange={(kind) => updatePackage(id, { kind })}
            options={[
              { value: "pkg", label: "Nodes" },
              { value: "interface", label: "Interfaces" },
            ]}
          />
        </PropRow>
      </Section>
      <Section title="package.xml" defaultOpen={false}>
        <Field label="Version" value={pkg.version} mono placeholder="0.0.0" onCommit={(version) => updatePackage(id, { version })} />
        <Field label="License" value={pkg.license} placeholder="Apache-2.0" onCommit={(license) => updatePackage(id, { license })} />
        <Field
          label="Maintainer"
          value={pkg.maintainer.name}
          onCommit={(name) => updatePackage(id, { maintainer: { ...pkg.maintainer, name } })}
        />
        <Field
          label="Email"
          value={pkg.maintainer.email}
          onCommit={(email) => updatePackage(id, { maintainer: { ...pkg.maintainer, email } })}
        />
      </Section>
      <Notes value={pkg.description} onChange={(description) => updatePackage(id, { description })} />
      <Actions ids={[id]} deleteLabel="Delete package" />
    </>
  );
}
