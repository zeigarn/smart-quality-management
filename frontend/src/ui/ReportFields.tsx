import type { Severity } from '../labels'
import { t } from '../language'
import { useDefectTypes } from '../pages/queries'
import { Input, options, Select, TextArea, type Values } from './form'

/** What was found, the same for an inspection and for a report by hand. */
export function ReportFields({ quantity, failed = 0 }: { quantity: number; failed?: number }) {
  const types = useDefectTypes()
  const active = types.data?.filter((type) => type.active)
  return (
    <>
      <div className="grid gap-5 sm:grid-cols-2">
        <Select
          label={t.common.defectType}
          name="defectTypeId"
          key={types.isSuccess ? 'ready' : 'loading'}
          hint={types.isError ? t.common.listFailed : active?.length === 0 ? t.report.noTypes : undefined}
        >
          {active?.map((type) => (
            <option key={type.id} value={type.id}>
              {type.name}
            </option>
          ))}
        </Select>
        <Select label={t.common.severity} name="severity">
          {options(t.severities)}
        </Select>
      </div>
      <Input
        label={t.report.affected}
        name="quantityAffected"
        inputMode="numeric"
        autoComplete="off"
        hint={failed > 1 ? t.report.ofLotAtLeast(quantity, failed) : t.report.ofLot(quantity)}
      />
      <TextArea label={t.report.description} name="description" />
    </>
  )
}

export function readReport(values: Values) {
  return {
    defectTypeId: values.choice('defectTypeId'),
    severity: values.choice('severity') as Severity,
    quantityAffected: values.number('quantityAffected'),
    description: values.text('description'),
  }
}
