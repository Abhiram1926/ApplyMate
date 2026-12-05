import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import Button from './Button'
import Input from './Input'
import Select from './Select'

describe('Button', () => {
  it('calls onClick when clicked', async () => {
    const handleClick = vi.fn()
    render(<Button onClick={handleClick}>Save</Button>)
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(handleClick).toHaveBeenCalledTimes(1)
  })

  it('is disabled and busy while loading, so it cannot be double-submitted', async () => {
    const handleClick = vi.fn()
    render(<Button loading onClick={handleClick}>Save</Button>)
    const button = screen.getByRole('button', { name: 'Save' })
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute('aria-busy', 'true')
    await userEvent.click(button)
    expect(handleClick).not.toHaveBeenCalled()
  })

  it('defaults to type="button" to avoid accidental form submits', () => {
    render(<Button>Click</Button>)
    expect(screen.getByRole('button')).toHaveAttribute('type', 'button')
  })
})

describe('Input', () => {
  it('connects the label to the input', async () => {
    render(<Input label="Email" />)
    const input = screen.getByLabelText('Email')
    await userEvent.type(input, 'dev@example.com')
    expect(input).toHaveValue('dev@example.com')
  })

  it('marks the field invalid and links the error message', () => {
    render(<Input label="Email" error="Email is required" />)
    const input = screen.getByLabelText('Email')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAccessibleDescription('Email is required')
  })

  it('shows the hint when there is no error', () => {
    render(<Input label="Email" hint="We never share it" />)
    expect(screen.getByLabelText('Email')).toHaveAccessibleDescription('We never share it')
    expect(screen.getByLabelText('Email')).not.toHaveAttribute('aria-invalid')
  })
})

describe('Select', () => {
  it('renders the placeholder and options and reports changes', async () => {
    const handleChange = vi.fn()
    render(
      <Select
        label="Status"
        placeholder="Choose"
        options={[{ value: 'applied', label: 'Applied' }, { value: 'offer', label: 'Offer' }]}
        value=""
        onChange={handleChange}
      />,
    )
    const trigger = screen.getByRole('combobox', { name: 'Status' })
    expect(trigger).toHaveTextContent('Choose') // placeholder while nothing is chosen
    await userEvent.click(trigger)
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(['Choose', 'Applied', 'Offer'])
    await userEvent.click(screen.getByRole('option', { name: 'Offer' }))
    expect(handleChange).toHaveBeenCalledWith({ target: { name: undefined, value: 'offer', type: 'select-one' } })
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument() // menu closes after choosing

    // Keyboard: open with ArrowDown, move, pick with Enter.
    trigger.focus()
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{Enter}')
    expect(handleChange).toHaveBeenLastCalledWith({ target: { name: undefined, value: 'applied', type: 'select-one' } })
  })
})
