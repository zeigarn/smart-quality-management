import { severities, type Severity } from '../labels'
import { useDefectTypes } from '../pages/queries'
import { Input, options, Select, TextArea, type Values } from './form'

/** What was found, the same for an inspection and for a report by hand. */
export function ReportFields({ quantity }: { quantity: number }) {
  const types = useDefectTypes()
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <Select label="Defect type" name="defectTypeId" key={types.isSuccess ? 'ready' : 'loading'}>
        {types.data
          ?.filter((t) => t.active)
          .map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
      </Select>
      <Select label="Severity" name="severity" defaultValue="MAJOR">
        {options(severities)}
      </Select>
      <Input
        label="Parts affected"
        name="quantityAffected"
        type="number"
        inputMode="numeric"
        min={1}
        max={quantity}
        hint={`Of ${quantity} in the lot`}
      />
      <div className="sm:col-span-3">
        <TextArea label="Description" name="description" />
      </div>
    </div>
  )
}

export function readReport(values: Values) {
  return {
    defectTypeId: values.text('defectTypeId'),
    severity: values.text('severity') as Severity,
    quantityAffected: values.number('quantityAffected'),
    description: values.text('description'),
  }
}
