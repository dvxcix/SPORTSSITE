import sharp from 'sharp'

const MAX_PIXELS = 40_000_000
const MAX_FRAMES = 180
const formats: Record<string, string> = { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', heif: 'image/avif' }

/** Decode and re-encode permitted raster formats; never serve client bytes verbatim. */
export async function validateUploadImage(input: Buffer, declaredType: string, maxBytes: number) {
  const image = sharp(input, { animated: true, limitInputPixels: MAX_PIXELS, failOn: 'warning' }).rotate()
  const meta = await image.metadata()
  const frames = meta.pages ?? 1
  const height = meta.pageHeight ?? meta.height
  if (!meta.format || formats[meta.format] !== declaredType || (meta.format === 'heif' && meta.compression !== 'av1')) throw new Error('Unsupported image format')
  if (!meta.width || !height || meta.width > 12_000 || height > 12_000 || frames > MAX_FRAMES || meta.width * height * frames > MAX_PIXELS) throw new Error('Unsupported image dimensions')
  // Re-encoding removes appended content and metadata, and forces a complete decode.
  const animated = frames > 1
  const contentType = animated ? 'image/webp' : meta.hasAlpha ? 'image/png' : 'image/jpeg'
  const ext = animated ? 'webp' : meta.hasAlpha ? 'png' : 'jpg'
  const buffer = await (animated ? image.webp({ quality: 88, effort: 3 }) : meta.hasAlpha ? image.png() : image.jpeg({ quality: 88 })).toBuffer()
  if (!buffer.length || buffer.length > maxBytes) throw new Error('Image exceeds upload limit')
  return { buffer, contentType, ext }
}
