import { zodResolver } from "@hookform/resolvers/zod";
import type { FieldValues, Resolver } from "react-hook-form";
import type { ZodType, ZodTypeDef } from "zod";

/** A catalog form's raw values: every input is text, and an empty one means "no value". */
export type CatalogFormValues<TField extends string> = Record<TField, string>;

function blankToAbsent(values: Record<string, string>): Record<string, string | undefined> {
  return Object.fromEntries(
    Object.entries(values).map(([field, value]) => [field, value.trim() === "" ? undefined : value]),
  );
}

/**
 * Validates with the shared create schema after treating empty inputs as absent, so an empty
 * optional email or Telegram handle isn't reported as malformed.
 */
export function catalogFormResolver<
  TField extends string,
  TOutput extends FieldValues,
  TInput extends FieldValues,
>(
  schema: ZodType<TOutput, ZodTypeDef, TInput>,
): Resolver<CatalogFormValues<TField>, unknown, TOutput> {
  const resolve = zodResolver(schema);
  return (values, context, options) =>
    resolve(blankToAbsent(values) as never, context, options as never) as ReturnType<
      Resolver<CatalogFormValues<TField>, unknown, TOutput>
    >;
}

/**
 * Turns validated form output into a PATCH body: an optional field left empty is sent as `null`,
 * which clears it (an absent key would leave the old value in place).
 */
export function clearedAsNull<TOutput extends object, TOptional extends keyof TOutput>(
  output: TOutput,
  optionalFields: readonly TOptional[],
): Omit<TOutput, TOptional> & { [K in TOptional]: NonNullable<TOutput[K]> | null } {
  const payload: Record<string, unknown> = { ...(output as Record<string, unknown>) };
  for (const field of optionalFields) {
    payload[field as string] = output[field] ?? null;
  }
  return payload as Omit<TOutput, TOptional> & { [K in TOptional]: NonNullable<TOutput[K]> | null };
}

/** Form defaults from a saved record: absent fields become empty inputs. */
export function toFormValues<TField extends string>(
  fields: readonly TField[],
  record: Partial<Record<TField, string>> | undefined,
): CatalogFormValues<TField> {
  return Object.fromEntries(fields.map((field) => [field, record?.[field] ?? ""])) as CatalogFormValues<TField>;
}
