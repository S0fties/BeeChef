import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import PhotoEditor from '../src/components/social/PhotoEditor.jsx'
import { cropImage } from '../src/utils/imageProcessing'

// Stand-in for the cropping library: it reports a fixed crop area at once and
// shows the settings it received, so the test can follow aspect, zoom and
// rotation without real dragging.
vi.mock('react-easy-crop', async () => {
  const { useEffect } = await import('react')
  return {
    default: function FakeCropper({ aspect, rotation, zoom, onCropComplete }) {
      useEffect(() => {
        onCropComplete({ x: 0, y: 0, width: 50, height: 50 }, { x: 10, y: 20, width: 300, height: 300 })
      }, [onCropComplete])
      return (
        <div
          data-testid="cropper"
          data-aspect={String(aspect)}
          data-rotation={String(rotation)}
          data-zoom={String(zoom)}
        />
      )
    },
  }
})

vi.mock('../src/utils/imageProcessing', () => ({
  cropImage: vi.fn(),
}))

const photo = new File(['img'], 'meal.png', { type: 'image/png' })
const edited = new File(['cropped'], 'meal.jpg', { type: 'image/jpeg' })

function renderEditor() {
  const onDone = vi.fn()
  const onCancel = vi.fn()
  render(<PhotoEditor file={photo} src="blob:meal" onDone={onDone} onCancel={onCancel} />)
  return { onDone, onCancel }
}

const cropper = () => screen.getByTestId('cropper')

beforeEach(() => {
  vi.resetAllMocks()
  cropImage.mockResolvedValue(edited)
})

describe('PhotoEditor', () => {
  it('opens as a dialog with a square crop', () => {
    renderEditor()

    expect(screen.getByRole('dialog', { name: 'Edit photo' })).toBeInTheDocument()
    expect(cropper()).toHaveAttribute('data-aspect', '1')
    expect(screen.getByRole('button', { name: 'Square' })).toHaveAttribute('aria-pressed', 'true')
  })

  it.each([
    ['Portrait 4:5', String(4 / 5)],
    ['Landscape 4:3', String(4 / 3)],
  ])('switches to the %s crop', async (label, aspect) => {
    const user = userEvent.setup()
    renderEditor()

    await user.click(screen.getByRole('button', { name: label }))

    expect(cropper()).toHaveAttribute('data-aspect', aspect)
    expect(screen.getByRole('button', { name: label })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Square' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('rotates a quarter turn at a time', async () => {
    const user = userEvent.setup()
    renderEditor()

    await user.click(screen.getByRole('button', { name: 'Rotate' }))
    expect(cropper()).toHaveAttribute('data-rotation', '90')

    for (let turn = 0; turn < 3; turn += 1) {
      await user.click(screen.getByRole('button', { name: 'Rotate' }))
    }
    expect(cropper()).toHaveAttribute('data-rotation', '0')
  })

  it('zooms with the slider', () => {
    renderEditor()

    fireEvent.change(screen.getByRole('slider', { name: 'Zoom' }), { target: { value: '2.5' } })

    expect(cropper()).toHaveAttribute('data-zoom', '2.5')
  })

  it('crops with the chosen area and rotation, then hands back the new file', async () => {
    const user = userEvent.setup()
    const { onDone } = renderEditor()

    await user.click(screen.getByRole('button', { name: 'Rotate' }))
    await user.click(screen.getByRole('button', { name: 'Done' }))

    expect(cropImage).toHaveBeenCalledWith(photo, { x: 10, y: 20, width: 300, height: 300 }, 90)
    expect(onDone).toHaveBeenCalledWith(edited)
  })

  it('locks the buttons while the photo is being cropped', async () => {
    const user = userEvent.setup()
    let finish
    cropImage.mockReturnValue(new Promise((resolve) => (finish = resolve)))
    renderEditor()

    await user.click(screen.getByRole('button', { name: 'Done' }))

    expect(screen.getByRole('button', { name: 'Applying...' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled()
    finish(edited)
  })

  it('stays open and explains when cropping fails', async () => {
    const user = userEvent.setup()
    cropImage.mockRejectedValue(new Error('canvas failed'))
    const { onDone } = renderEditor()

    await user.click(screen.getByRole('button', { name: 'Done' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Couldn't edit this photo. Please try again.",
    )
    expect(onDone).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Done' })).toBeEnabled()
  })

  it('cancels without changing the photo', async () => {
    const user = userEvent.setup()
    const { onCancel, onDone } = renderEditor()

    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onDone).not.toHaveBeenCalled()
    expect(cropImage).not.toHaveBeenCalled()
  })
})
