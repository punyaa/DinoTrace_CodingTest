import { z } from 'zod'

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  PORT: z.coerce.number().int().default(3001),
  PROVIDER_DELAY_MS: z.coerce.number().int().min(0).default(4000),
  SAMPLE_VIDEO_URL: z.string().default('/samples/sample.mp4'),
})

export const env = schema.parse({
  DATABASE_URL: process.env.DATABASE_URL ?? 'postgres://dino:dino@127.0.0.1:5432/dinotrace',
  PORT: process.env.PORT,
  PROVIDER_DELAY_MS: process.env.PROVIDER_DELAY_MS,
  SAMPLE_VIDEO_URL: process.env.SAMPLE_VIDEO_URL,
})
