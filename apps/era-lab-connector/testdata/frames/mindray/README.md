# Mindray analyzer frames

## Naming

`<device>_<model>_<case>.<hl7|astm|bin|txt>` plus `<same>.expected.json`:

```json
{
  "results": [{ "code": "", "name": "", "value": "", "unit": "", "refRange": "", "flag": "" }],
  "patientId": optional,
  "errors": []
}
```

## Anonymisation checklist

Replace names, IDs, DOB, phone. Do **not** alter numeric values, units, flags, or framing bytes. Use `scripts/anonymize-fixture.mjs`.

## Export from server raw store

1. Identify the capture/packet id for the run.
2. Export the raw frame bytes from the connector data store (same encoding as on the wire).
3. Save under this folder with the naming convention.
4. Anonymise PII tokens via the map file.
5. Write `.expected.json` for the **correct** parse (value not range; unit not duplicated `#`).
