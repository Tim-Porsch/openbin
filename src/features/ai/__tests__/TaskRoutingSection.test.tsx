import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AiSettings, OpenCodeGoModel } from '@/types';

vi.mock('../useOpenCodeGoModels', () => ({
  useOpenCodeGoModels: vi.fn(),
}));

import { TaskRoutingSection } from '../TaskRoutingSection';
import { useOpenCodeGoModels } from '../useOpenCodeGoModels';

const mockUseOpenCodeGoModels = vi.mocked(useOpenCodeGoModels);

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

const baseSettings: AiSettings = {
  id: 's1',
  provider: 'openai',
  apiKey: 'sk-test',
  model: 'gpt-5-mini',
  endpointUrl: null,
  customPrompt: null,
  commandPrompt: null,
  queryPrompt: null,
  structurePrompt: null,
  reorganizationPrompt: null,
  tagSuggestionPrompt: null,
  temperature: null,
  maxTokens: null,
  topP: null,
  requestTimeout: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  mockUseOpenCodeGoModels.mockReturnValue({
    models: [flash, coder],
    isLoading: false,
    error: null,
    loaded: true,
    retry: vi.fn(),
  });
});

describe('TaskRoutingSection OpenCode Go', () => {
  it('renders the OpenCode Go picker when OpenCode Go is the default provider', () => {
    const settings: AiSettings = {
      ...baseSettings,
      provider: 'opencode-go',
      model: 'deepseek-v4.1-flash',
    };

    render(
      <TaskRoutingSection
        settings={settings}
        overrides={{}}
        onChange={vi.fn()}
      />,
    );

    expect(mockUseOpenCodeGoModels).toHaveBeenCalledWith(true);
    expect(
      screen.getByRole('button', { name: 'Bilderkennung-Modell: Standard (deepseek-v4.1-flash)' }),
    ).toHaveTextContent('Standard (deepseek-v4.1-flash)');
    expect(
      screen.getByRole('button', { name: 'Schneller Text-Modell: Standard (deepseek-v4.1-flash)' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Komplexer Text-Modell: Standard (deepseek-v4.1-flash)' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/keine Bildeingabe/),
    ).not.toBeInTheDocument();
  });

  it('warns when a non-vision OpenCode Go model is selected for vision tasks', () => {
    const settings: AiSettings = {
      ...baseSettings,
      providerConfigs: {
        'opencode-go': { apiKey: 'oc_sk_test', model: flash.id, endpointUrl: null },
      },
    };

    render(
      <TaskRoutingSection
        settings={settings}
        overrides={{
          vision: { provider: 'opencode-go', model: coder.id, endpointUrl: null },
        }}
        onChange={vi.fn()}
      />,
    );

    expect(mockUseOpenCodeGoModels).toHaveBeenCalledWith(true);
    expect(
      screen.getByRole('button', { name: 'Bilderkennung-Modell: Qwen3 Coder Plus (qwen3-coder-plus)' }),
    ).toHaveTextContent('Qwen3 Coder Plus (qwen3-coder-plus)');
    expect(
      screen.getByText('Dieses Modell akzeptiert keine Bildeingabe – für Bildaufgaben ist ein Modell mit Bilderkennung nötig.'),
    ).toBeInTheDocument();
  });

  it('does not warn when the vision model supports images', () => {
    const settings: AiSettings = {
      ...baseSettings,
      providerConfigs: {
        'opencode-go': { apiKey: 'oc_sk_test', model: flash.id, endpointUrl: null },
      },
    };

    render(
      <TaskRoutingSection
        settings={settings}
        overrides={{
          vision: { provider: 'opencode-go', model: flash.id, endpointUrl: null },
        }}
        onChange={vi.fn()}
      />,
    );

    expect(
      screen.queryByText(/keine Bildeingabe/),
    ).not.toBeInTheDocument();
  });

  it('auto-populates the default OpenCode Go model when switching provider', () => {
    const onChange = vi.fn();
    const settings: AiSettings = {
      ...baseSettings,
      providerConfigs: {
        openai: { apiKey: 'sk-test', model: 'gpt-5-mini', endpointUrl: null },
        'opencode-go': { apiKey: 'oc_sk_test', model: 'deepseek-v4.1-flash', endpointUrl: null },
      },
    };

    render(
      <TaskRoutingSection
        settings={settings}
        overrides={{}}
        onChange={onChange}
      />,
    );

    fireEvent.click(screen.getAllByRole('button', { name: 'Anbieter' })[0]);
    fireEvent.click(screen.getByRole('option', { name: 'OpenCode Go' }));

    expect(onChange).toHaveBeenCalledWith('vision', {
      provider: 'opencode-go',
      model: 'deepseek-v4.1-flash',
      endpointUrl: null,
    });
  });

  it('warns when the inherited default OpenCode Go model has no vision', () => {
    const settings: AiSettings = {
      ...baseSettings,
      provider: 'opencode-go',
      model: coder.id,
    };

    render(
      <TaskRoutingSection
        settings={settings}
        overrides={{}}
        onChange={vi.fn()}
      />,
    );

    expect(
      screen.getByRole('button', { name: 'Bilderkennung-Modell: Standard (qwen3-coder-plus)' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Dieses Modell akzeptiert keine Bildeingabe – für Bildaufgaben ist ein Modell mit Bilderkennung nötig.'),
    ).toBeInTheDocument();
  });

  it('enables model loading when an override alone uses OpenCode Go', () => {
    const settings: AiSettings = {
      ...baseSettings,
      provider: 'openai',
    };

    render(
      <TaskRoutingSection
        settings={settings}
        overrides={{
          vision: { provider: 'opencode-go', model: coder.id, endpointUrl: null },
        }}
        onChange={vi.fn()}
      />,
    );

    expect(mockUseOpenCodeGoModels).toHaveBeenCalledWith(true);
    expect(
      screen.getByRole('button', { name: 'Bilderkennung-Modell: Qwen3 Coder Plus (qwen3-coder-plus)' }),
    ).toBeInTheDocument();
  });

  it('does not carry a non-empty override model from an OpenAI-compatible provider to OpenCode Go', () => {
    const onChange = vi.fn();
    const settings: AiSettings = {
      ...baseSettings,
      providerConfigs: {
        openai: { apiKey: 'sk-test', model: 'gpt-5-mini', endpointUrl: null },
        'openai-compatible': { apiKey: '', model: 'llava', endpointUrl: 'http://localhost:11434/v1' },
        'opencode-go': { apiKey: 'oc_sk_test', model: coder.id, endpointUrl: null },
      },
    };

    render(
      <TaskRoutingSection
        settings={settings}
        overrides={{
          vision: { provider: 'openai-compatible', model: 'llava', endpointUrl: 'http://localhost:11434/v1' },
        }}
        onChange={onChange}
      />,
    );

    fireEvent.click(screen.getAllByRole('button', { name: 'Anbieter' })[0]);
    fireEvent.click(screen.getByRole('option', { name: 'OpenCode Go' }));

    expect(onChange).toHaveBeenCalledWith('vision', {
      provider: 'opencode-go',
      model: coder.id,
      endpointUrl: null,
    });
  });

  it('does not carry a non-empty override model from OpenAI to OpenCode Go', () => {
    const onChange = vi.fn();
    const settings: AiSettings = {
      ...baseSettings,
      providerConfigs: {
        openai: { apiKey: 'sk-test', model: 'gpt-5-mini', endpointUrl: null },
        'opencode-go': { apiKey: 'oc_sk_test', model: 'deepseek-v4.1-flash', endpointUrl: null },
      },
    };

    render(
      <TaskRoutingSection
        settings={settings}
        overrides={{
          vision: { provider: 'openai', model: 'gpt-5-mini', endpointUrl: null },
        }}
        onChange={onChange}
      />,
    );

    fireEvent.click(screen.getAllByRole('button', { name: 'Anbieter' })[0]);
    fireEvent.click(screen.getByRole('option', { name: 'OpenCode Go' }));

    expect(onChange).toHaveBeenCalledWith('vision', {
      provider: 'opencode-go',
      model: 'deepseek-v4.1-flash',
      endpointUrl: null,
    });
  });

  it('uses the saved OpenCode Go provider config model when switching to OpenCode Go', () => {
    const onChange = vi.fn();
    const settings: AiSettings = {
      ...baseSettings,
      providerConfigs: {
        openai: { apiKey: 'sk-test', model: 'gpt-5-mini', endpointUrl: null },
        'opencode-go': { apiKey: 'oc_sk_test', model: coder.id, endpointUrl: null },
      },
    };

    render(
      <TaskRoutingSection
        settings={settings}
        overrides={{}}
        onChange={onChange}
      />,
    );

    fireEvent.click(screen.getAllByRole('button', { name: 'Anbieter' })[0]);
    fireEvent.click(screen.getByRole('option', { name: 'OpenCode Go' }));

    expect(onChange).toHaveBeenCalledWith('vision', {
      provider: 'opencode-go',
      model: coder.id,
      endpointUrl: null,
    });
  });

  it('uses the active non-default OpenCode Go model when no provider config exists', () => {
    const onChange = vi.fn();
    const settings: AiSettings = {
      ...baseSettings,
      provider: 'opencode-go',
      model: coder.id,
    };

    render(
      <TaskRoutingSection
        settings={settings}
        overrides={{}}
        onChange={onChange}
      />,
    );

    fireEvent.click(screen.getAllByRole('button', { name: 'Anbieter' })[0]);
    fireEvent.click(screen.getByRole('option', { name: 'OpenCode Go' }));

    expect(onChange).toHaveBeenCalledWith('vision', {
      provider: 'opencode-go',
      model: coder.id,
      endpointUrl: null,
    });
  });

  it('clears the OpenCode Go model when switching to a provider without saved config', () => {
    const onChange = vi.fn();
    const settings: AiSettings = {
      ...baseSettings,
      provider: 'opencode-go',
      model: coder.id,
      providerConfigs: {
        openai: { apiKey: 'sk-test', model: 'gpt-5-mini', endpointUrl: null },
        'openai-compatible': { apiKey: '', model: '', endpointUrl: null },
        'opencode-go': { apiKey: 'oc_sk_test', model: coder.id, endpointUrl: null },
      },
    };

    render(
      <TaskRoutingSection
        settings={settings}
        overrides={{
          vision: { provider: 'opencode-go', model: coder.id, endpointUrl: null },
        }}
        onChange={onChange}
      />,
    );

    fireEvent.click(screen.getAllByRole('button', { name: 'Anbieter' })[0]);
    fireEvent.click(screen.getByRole('option', { name: 'Selbst gehostet' }));

    expect(onChange).toHaveBeenCalledWith('vision', {
      provider: 'openai-compatible',
      model: '',
      endpointUrl: null,
    });
  });

  it('seeds the target provider model and endpoint when switching away from OpenCode Go', () => {
    const onChange = vi.fn();
    const settings: AiSettings = {
      ...baseSettings,
      provider: 'opencode-go',
      model: coder.id,
      providerConfigs: {
        openai: { apiKey: 'sk-test', model: 'gpt-5-mini', endpointUrl: null },
        'openai-compatible': { apiKey: '', model: 'llava', endpointUrl: 'http://saved:11434/v1' },
        'opencode-go': { apiKey: 'oc_sk_test', model: coder.id, endpointUrl: null },
      },
    };

    render(
      <TaskRoutingSection
        settings={settings}
        overrides={{
          vision: { provider: 'opencode-go', model: coder.id, endpointUrl: null },
        }}
        onChange={onChange}
      />,
    );

    fireEvent.click(screen.getAllByRole('button', { name: 'Anbieter' })[0]);
    fireEvent.click(screen.getByRole('option', { name: 'OpenAI' }));

    expect(onChange).toHaveBeenCalledWith('vision', {
      provider: 'openai',
      model: 'gpt-5-mini',
      endpointUrl: null,
    });

    fireEvent.click(screen.getAllByRole('button', { name: 'Anbieter' })[0]);
    fireEvent.click(screen.getByRole('option', { name: 'Selbst gehostet' }));

    expect(onChange).toHaveBeenCalledWith('vision', {
      provider: 'openai-compatible',
      model: 'llava',
      endpointUrl: 'http://saved:11434/v1',
    });
  });

  it('resets the override to default when the inherited default picker option is chosen', () => {
    const onChange = vi.fn();
    const settings: AiSettings = {
      ...baseSettings,
      provider: 'opencode-go',
      model: 'deepseek-v4.1-flash',
    };

    render(
      <TaskRoutingSection
        settings={settings}
        overrides={{}}
        onChange={onChange}
      />,
    );

    fireEvent.click(
      screen.getByRole('button', { name: 'Bilderkennung-Modell: Standard (deepseek-v4.1-flash)' }),
    );
    fireEvent.click(
      screen.getByRole('option', { name: 'Standard (deepseek-v4.1-flash)' }),
    );

    expect(onChange).toHaveBeenCalledWith('vision', null);
  });

  it('uses the saved OpenCode Go model when a provider-only override has no model', () => {
    const settings: AiSettings = {
      ...baseSettings,
      provider: 'openai',
      model: 'gpt-5-mini',
      providerConfigs: {
        openai: { apiKey: 'sk-test', model: 'gpt-5-mini', endpointUrl: null },
        'opencode-go': { apiKey: 'oc_sk_test', model: coder.id, endpointUrl: null },
      },
    };

    render(
      <TaskRoutingSection
        settings={settings}
        overrides={{
          vision: { provider: 'opencode-go', model: null, endpointUrl: null },
        }}
        onChange={vi.fn()}
      />,
    );

    expect(screen.getByRole('button', { name: 'Bilderkennung-Modell: Qwen3 Coder Plus (qwen3-coder-plus)' })).toBeInTheDocument();
    expect(
      screen.getByText('Dieses Modell akzeptiert keine Bildeingabe – für Bildaufgaben ist ein Modell mit Bilderkennung nötig.'),
    ).toBeInTheDocument();
  });

  it('keeps provider null when selecting a real model on the inherited default picker', () => {
    const onChange = vi.fn();
    const settings: AiSettings = {
      ...baseSettings,
      provider: 'opencode-go',
      model: 'deepseek-v4.1-flash',
    };

    render(
      <TaskRoutingSection
        settings={settings}
        overrides={{}}
        onChange={onChange}
      />,
    );

    fireEvent.click(
      screen.getByRole('button', { name: 'Bilderkennung-Modell: Standard (deepseek-v4.1-flash)' }),
    );
    fireEvent.click(
      screen.getByRole('option', { name: /Qwen3 Coder Plus/ }),
    );

    expect(onChange).toHaveBeenCalledWith('vision', {
      provider: null,
      model: coder.id,
      endpointUrl: null,
    });
  });
});
