import * as z from "zod/mini";

// One lab's flash images, written by tools/binaries (BinaryDoc) and validated when fetched.
export const ProgramSchema = z.object({
  env: z.string(),
  commit: z.string(),
  parts: z
    .array(
      z.object({
        file: z.string().check(z.regex(/^[\da-f]+\.bin$/)),
        address: z.number().check(z.nonnegative()),
        size: z.number().check(z.positive()),
        sha256: z.string(),
        md5: z.string(),
      }),
    )
    .check(z.minLength(1)),
});

export type Program = z.infer<typeof ProgramSchema>;
export type ProgramPart = Program["parts"][number];
