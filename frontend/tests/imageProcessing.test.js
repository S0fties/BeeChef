import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  MAX_AVATAR_SIDE,
  MAX_IMAGE_SIDE,
  fitWithin,
  prepareForUpload,
  toJpegName,
} from '../src/utils/imageProcessing'

describe('fitWithin', () => {
  it('keeps an image that is already small enough', () => {
    expect(fitWithin(800, 600, 1600)).toEqual({ width: 800, height: 600 })
  })

  it('scales a wide photo down by its longest side', () => {
    expect(fitWithin(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200 })
  })

  it('scales a tall photo down by its longest side', () => {
    expect(fitWithin(3024, 4032, 1600)).toEqual({ width: 1200, height: 1600 })
  })

  it('never returns a zero side', () => {
    expect(fitWithin(10000, 2, 1600)).toEqual({ width: 1600, height: 1 })
  })

  it('uses a phone-friendly default size', () => {
    expect(MAX_IMAGE_SIDE).toBe(1600)
  })
})

describe('toJpegName', () => {
  it.each([
    ['meal.png', 'meal.jpg'],
    ['IMG_0042.webp', 'IMG_0042.jpg'],
    ['photo.final.jpeg', 'photo.final.jpg'],
    ['no-extension', 'no-extension.jpg'],
    ['', 'photo.jpg'],
  ])('renames %s to %s', (name, expected) => {
    expect(toJpegName(name)).toBe(expected)
  })
})

describe('prepareForUpload', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('can shrink a photo further, for profile photos', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 3000, height: 4000 })))
    const drawImage = vi.fn()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      fillRect: vi.fn(),
      drawImage,
    })
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done) =>
      done(new Blob(['tiny'])),
    )
    const file = new File(['a much larger photo'], 'me.png', { type: 'image/png' })

    const result = await prepareForUpload(file, MAX_AVATAR_SIDE)

    expect(result.name).toBe('me.jpg')
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 384, 512)
  })

  it('keeps the original file when the browser cannot process images', async () => {
    // jsdom has no createImageBitmap or canvas drawing, like some old browsers.
    const file = new File(['png'], 'meal.png', { type: 'image/png' })

    await expect(prepareForUpload(file)).resolves.toBe(file)
  })
})
