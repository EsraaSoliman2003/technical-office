/** A query-string value: one value, or several sent as repeated keys (`?status=A&status=B`). */
export type QueryParamValue = string | number | boolean | readonly string[] | undefined;

/** Query string without empty values (`search=""`, a cleared filter, an empty multi-value filter). */
export function cleanParams(params: Record<string, QueryParamValue>) {
  return Object.fromEntries(
    Object.entries(params).filter(([, value]) =>
      Array.isArray(value) ? value.length > 0 : value !== undefined && value !== ""
    )
  );
}
