import { severities, type Severity } from '../labels'
import { useDefectTypes } from '../pages/queries'
import { Input, options, Select, TextArea, type Values } from './form'

/** What was found, the same for an inspection and for a report by hand. */
export function ReportFields({ quantity }: { quantity: number }) {
  const types = useDefectTypes()
  const active = types.data?.filter((t) => t.active)
  return (
    <>
      <div className="grid gap-5 sm:grid-cols-2">
        <Select
          label="Defect type"
          name="defectTypeId"
          key={types.isSuccess ? 'ready' : 'loading'}
          hint={
            types.isError
              ? 'The list could not be loaded. Close this and try again.'
              : active?.length === 0
                ? 'There are no defect types yet. An engineer adds them on the page “Defect types”.'
                : undefined
          }
        >
          {active?.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </Select>
        <Select label="Severity" name="severity" defaultValue="MAJOR">
          {options(severities)}
        </Select>
      </div>
      <Input
        label="Parts affected"
        name="quantityAffected"
        inputMode="numeric"
        autoComplete="off"
        hint={`Of ${quantity} in the lot`}
      />
      <TextArea label="Description" name="description" />
    </>
  )
}

export function readReport(values: Values) {
  return {
    defectTypeId: values.choice('defectTypeId'),
    severity: values.text('severity') as Severity,
    quantityAffected: values.number('quantityAffected'),
    description: values.text('description'),
  }
}
