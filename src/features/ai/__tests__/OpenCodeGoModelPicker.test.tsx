import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { OpenCodeGoModel } from '@/types';
import { OpenCodeGoModelPicker } from '../OpenCodeGoModelPicker';

const flash: OpenCodeGoModel = {
  id: 'deepseek-v4.1-flash',
  name: 'DeepSeek V4.1 Flash',
  description: 'Fast general-purpose model',
  vision: true,
  tools: true,
  structuredOutput: true,
  contextLimit: 128000,
  outputLimit: 8192,
  inputPrice: null,
  outputPrice: null,
  free: false,
  temperature: true,
  topP: true,
};

const coder: OpenCodeGoModel = {
  id: 'qwen3-coder-plus',
  name: 'Qwen3 Coder Plus',
  description: 'Code specialist',
  vision: false,
  tools: true,
  structuredOutput: true,
  contextLimit: 262144,
  outputLimit: 16384,
  inputPrice: null,
  outputPrice: null,
  free: true,
  temperature: true,
  topP: true,
};

describe('OpenCodeGoModelPicker', () => {
  it('includes the trigger label in the accessible name and shows the selected model', () => {
    render(
      <OpenCodeGoModelPicker
        value={flash.id}
        onChange={vi.fn()}
        models={[flash, coder]}
        ariaLabel="Modell"
      />,
    );

    expect(
      screen.getByRole('button', {
        name: 'Modell: DeepSeek V4.1 Flash (deepseek-v4.1-flash)',
      }),
    ).toHaveTextContent('DeepSeek V4.1 Flash (deepseek-v4.1-flash)');
  });

  it('opens, focuses search, shows model details and badges, and selects a model', async () => {
    const onChange = vi.fn();
    render(
      <OpenCodeGoModelPicker
        value=""
        onChange={onChange}
        models={[flash, coder]}
        ariaLabel="Modell"
        placeholder="Modell auswählen"
      />,
    );

    const trigger = screen.getByRole('button', { name: 'Modell: Modell auswählen' });
    expect(trigger).toHaveTextContent('Modell auswählen');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(trigger).not.toHaveAttribute('aria-controls');

    fireEvent.click(trigger);

    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByLabelText('Modelle suchen')).toHaveFocus();
    const listbox = screen.getByRole('listbox');
    expect(trigger).toHaveAttribute('aria-controls', listbox.id);
    expect(within(listbox).getByText('DeepSeek V4.1 Flash')).toBeInTheDocument();
    expect(within(listbox).getByText('deepseek-v4.1-flash')).toBeInTheDocument();
    expect(within(listbox).getByText('Qwen3 Coder Plus')).toBeInTheDocument();
    expect(within(listbox).getByText('Keine Bilderkennung')).toBeInTheDocument();
    expect(within(listbox).getByText('Kostenlos')).toBeInTheDocument();

    fireEvent.click(within(listbox).getByRole('option', { name: /Qwen3 Coder Plus/ }));

    expect(onChange).toHaveBeenCalledWith(coder.id, coder);
    expect(trigger).toHaveFocus();
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
  });

  it('filters models case-insensitively across id, name, and description', () => {
    render(
      <OpenCodeGoModelPicker
        value=""
        onChange={vi.fn()}
        models={[flash, coder]}
        ariaLabel="Modell"
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Modell: Modell auswählen' }));
    const search = screen.getByLabelText('Modelle suchen');
    const listbox = () => screen.getByRole('listbox');

    fireEvent.change(search, { target: { value: 'CODER' } });
    expect(within(listbox()).getByText('Qwen3 Coder Plus')).toBeInTheDocument();
    expect(within(listbox()).queryByText('DeepSeek V4.1 Flash')).not.toBeInTheDocument();

    fireEvent.change(search, { target: { value: 'general-purpose' } });
    expect(within(listbox()).getByText('DeepSeek V4.1 Flash')).toBeInTheDocument();
    expect(within(listbox()).queryByText('Qwen3 Coder Plus')).not.toBeInTheDocument();

    fireEvent.change(search, { target: { value: 'deepseek-v4.1' } });
    expect(within(listbox()).getByText('DeepSeek V4.1 Flash')).toBeInTheDocument();

    fireEvent.change(search, { target: { value: 'does-not-exist' } });
    expect(within(listbox()).getByText('Keine passenden Modelle')).toBeInTheDocument();
  });

  it('supports a default (inherited) option when value is empty', async () => {
    const onChange = vi.fn();
    render(
      <OpenCodeGoModelPicker
        value=""
        onChange={onChange}
        models={[flash]}
        ariaLabel="Modell"
        defaultOptionLabel="Standard (deepseek-v4.1-flash)"
      />,
    );

    const trigger = screen.getByRole('button', {
      name: 'Modell: Standard (deepseek-v4.1-flash)',
    });
    expect(trigger).toHaveTextContent('Standard (deepseek-v4.1-flash)');

    fireEvent.click(trigger);
    const defaultOption = screen.getByRole('option', { name: 'Standard (deepseek-v4.1-flash)' });
    expect(defaultOption).toHaveAttribute('aria-selected', 'true');

    fireEvent.click(defaultOption);
    expect(onChange).toHaveBeenCalledWith('');
    expect(trigger).toHaveFocus();
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
  });

  it('navigates options with keyboard and selects with Enter', async () => {
    const onChange = vi.fn();
    render(
      <OpenCodeGoModelPicker
        value=""
        onChange={onChange}
        models={[flash, coder]}
        ariaLabel="Modell"
      />,
    );

    const trigger = screen.getByRole('button', { name: 'Modell: Modell auswählen' });
    fireEvent.click(trigger);
    const search = screen.getByLabelText('Modelle suchen');
    const flashOption = screen.getByRole('option', { name: /DeepSeek V4.1 Flash/ });
    const coderOption = screen.getByRole('option', { name: /Qwen3 Coder Plus/ });

    expect(search).toHaveFocus();
    expect(flashOption).toHaveAttribute('data-active', 'true');
    expect(search).toHaveAttribute('aria-activedescendant', flashOption.id);

    fireEvent.keyDown(search, { key: 'ArrowDown' });
    expect(coderOption).toHaveAttribute('data-active', 'true');
    expect(search).toHaveAttribute('aria-activedescendant', coderOption.id);

    fireEvent.keyDown(search, { key: 'ArrowUp' });
    expect(flashOption).toHaveAttribute('data-active', 'true');

    fireEvent.keyDown(search, { key: 'End' });
    expect(coderOption).toHaveAttribute('data-active', 'true');

    fireEvent.keyDown(search, { key: 'Home' });
    expect(flashOption).toHaveAttribute('data-active', 'true');

    fireEvent.keyDown(search, { key: 'ArrowDown' });
    fireEvent.keyDown(search, { key: 'Enter' });

    expect(onChange).toHaveBeenCalledWith(coder.id, coder);
    expect(trigger).toHaveFocus();
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
  });

  it('includes the default option in keyboard navigation', () => {
    const onChange = vi.fn();
    render(
      <OpenCodeGoModelPicker
        value=""
        onChange={onChange}
        models={[flash]}
        ariaLabel="Modell"
        defaultOptionLabel="Standard (deepseek-v4.1-flash)"
      />,
    );

    const trigger = screen.getByRole('button', {
      name: 'Modell: Standard (deepseek-v4.1-flash)',
    });
    fireEvent.click(trigger);
    const search = screen.getByLabelText('Modelle suchen');
    const defaultOption = screen.getByRole('option', { name: 'Standard (deepseek-v4.1-flash)' });
    const flashOption = screen.getByRole('option', { name: /DeepSeek V4.1 Flash/ });

    expect(defaultOption).toHaveAttribute('data-active', 'true');
    fireEvent.keyDown(search, { key: 'ArrowDown' });
    expect(flashOption).toHaveAttribute('data-active', 'true');
    fireEvent.keyDown(search, { key: 'ArrowUp' });
    expect(defaultOption).toHaveAttribute('data-active', 'true');
    fireEvent.keyDown(search, { key: 'Enter' });

    expect(onChange).toHaveBeenCalledWith('');
  });

  it('shows loading state when no models are available yet and omits aria-controls', () => {
    render(
      <OpenCodeGoModelPicker
        value=""
        onChange={vi.fn()}
        models={[]}
        isLoading
        ariaLabel="Modell"
      />,
    );

    const trigger = screen.getByRole('button', { name: 'Modell: Modelle werden geladen…' });
    expect(trigger).toHaveTextContent('Modelle werden geladen…');
    expect(trigger).not.toHaveAttribute('aria-controls');
    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(trigger).not.toHaveAttribute('aria-controls');
    expect(screen.getByRole('status')).toHaveTextContent('Modelle werden geladen…');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('shows an error with a retry action and omits aria-controls', () => {
    const onRetry = vi.fn();
    render(
      <OpenCodeGoModelPicker
        value=""
        onChange={vi.fn()}
        models={[]}
        error="Modelle konnten nicht geladen werden"
        onRetry={onRetry}
        ariaLabel="Modell"
      />,
    );

    const trigger = screen.getByRole('button', { name: 'Modell: Modell auswählen' });
    expect(screen.getByRole('alert')).toHaveTextContent('Modelle konnten nicht geladen werden');
    fireEvent.click(trigger);
    expect(trigger).not.toHaveAttribute('aria-controls');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Erneut versuchen' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('closes on Escape restoring focus, and closes on outside click', async () => {
    render(
      <OpenCodeGoModelPicker
        value=""
        onChange={vi.fn()}
        models={[flash]}
        ariaLabel="Modell"
      />,
    );

    const trigger = screen.getByRole('button', { name: 'Modell: Modell auswählen' });

    fireEvent.click(trigger);
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    expect(screen.getByLabelText('Modelle suchen')).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(trigger).toHaveFocus();
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());

    fireEvent.click(trigger);
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    fireEvent.mouseDown(document.body);
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
  });

  it('does not open when the trigger is disabled', () => {
    render(
      <OpenCodeGoModelPicker
        value=""
        onChange={vi.fn()}
        models={[flash]}
        ariaLabel="Modell"
        disabled
      />,
    );

    const trigger = screen.getByRole('button', { name: 'Modell: Modell auswählen' });
    expect(trigger).toBeDisabled();
    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });
});
