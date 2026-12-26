import { fireEvent, render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PhotoUploadSection } from '../PhotoUploadSection';

vi.mock('@/lib/terminology', () => ({
  useTerminology: () => ({ bin: 'Kiste', bins: 'Kisten', Bin: 'Kiste', Bins: 'Kisten' }),
}));

const clickSpy = vi.fn();

function setup(overrides: Partial<React.ComponentProps<typeof PhotoUploadSection>> = {}) {
	const fileInputRef = createRef<HTMLInputElement>();
	const props = {
		photos: [] as File[],
		photoPreviews: [] as string[],
		onPhotoSelect: vi.fn(),
		onRemovePhoto: vi.fn(),
		onCameraClick: vi.fn(),
		onFilesDropped: vi.fn(),
		analyzing: false,
		fileInputRef,
		...overrides,
	};
	render(<PhotoUploadSection {...props} />);
	return { ...props, fileInputRef };
}

beforeEach(() => {
	vi.clearAllMocks();
	clickSpy.mockReset();
	vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(clickSpy);
});

afterEach(() => {
	vi.restoreAllMocks();
});

describe('PhotoUploadSection', () => {
	describe('empty-state drop zone as click target', () => {
		it('opens file picker when the drop zone is clicked', () => {
			setup();
			const zone = screen.getByRole('button', { name: /Fotos hinzufügen/i });
			fireEvent.click(zone);
			expect(clickSpy).toHaveBeenCalled();
		});

		it('does not open file picker when the camera button is clicked', () => {
			const { onCameraClick } = setup();
			clickSpy.mockClear();
			const cameraBtn = screen.getByRole('button', { name: /Kamera/i });
			fireEvent.click(cameraBtn);
			expect(onCameraClick).toHaveBeenCalled();
			expect(clickSpy).not.toHaveBeenCalled();
		});

		it('does not open file picker when Space is pressed on the camera button', () => {
			setup();
			clickSpy.mockClear();
			const cameraBtn = screen.getByRole('button', { name: /Kamera/i });
			fireEvent.keyDown(cameraBtn, { key: ' ' });
			expect(clickSpy).not.toHaveBeenCalled();
		});

		it('opens file picker via keyboard Enter on the drop zone', () => {
			setup();
			clickSpy.mockClear();
			const zone = screen.getByRole('button', { name: /Fotos hinzufügen/i });
			fireEvent.keyDown(zone, { key: 'Enter' });
			expect(clickSpy).toHaveBeenCalled();
		});

		it('opens file picker via keyboard Space on the drop zone', () => {
			setup();
			clickSpy.mockClear();
			const zone = screen.getByRole('button', { name: /Fotos hinzufügen/i });
			fireEvent.keyDown(zone, { key: ' ' });
			expect(clickSpy).toHaveBeenCalled();
		});
	});

	describe('drag and drop still works', () => {
		it('accepts dropped image files', () => {
			const { onFilesDropped } = setup();
			const zone = screen.getByRole('button', { name: /Fotos hinzufügen/i });
			const file = new File(['img'], 'photo.png', { type: 'image/png' });
			fireEvent.drop(zone, { dataTransfer: { files: [file] } });
			expect(onFilesDropped).toHaveBeenCalledWith([file]);
		});

		it('highlights zone on drag over', () => {
			setup();
			const zone = screen.getByRole('button', { name: /Fotos hinzufügen/i });
			fireEvent.dragOver(zone);
			expect(zone.className).toContain('border-[var(--accent)]');
		});
	});

	describe('single-bin photo limit', () => {
		function makeFiles(count: number) {
			return Array.from(
				{ length: count },
				(_, i) => new File(['img'], `photo-${i}.png`, { type: 'image/png' })
			);
		}

		it('rejects a picker selection that exceeds the remaining limit instead of truncating', () => {
			const photos = makeFiles(4);
			const { onPhotoSelect, fileInputRef } = setup({
				photos,
				photoPreviews: photos.map((_, i) => `blob:preview-${i}`),
			});
			const input = fileInputRef.current!;
			fireEvent.change(input, { target: { files: makeFiles(2) } });

			expect(onPhotoSelect).not.toHaveBeenCalled();
			const alert = screen.getByRole('alert');
			expect(alert.textContent).toMatch(/nur noch 1 weiteres Foto/i);
			expect(alert.textContent).toMatch(/wähle weniger Fotos/i);
			expect(input.value).toBe('');
		});

		it('allows reselecting a valid number of photos after rejecting overflow', () => {
			const photos = makeFiles(4);
			const { onPhotoSelect, fileInputRef } = setup({
				photos,
				photoPreviews: photos.map((_, i) => `blob:preview-${i}`),
			});
			const input = fileInputRef.current!;
			fireEvent.change(input, { target: { files: makeFiles(2) } });
			expect(onPhotoSelect).not.toHaveBeenCalled();

			fireEvent.change(input, { target: { files: makeFiles(1) } });
			expect(onPhotoSelect).toHaveBeenCalledTimes(1);
			expect(screen.queryByRole('alert')).toBeNull();
		});

		it('rejects dropped files that exceed the limit', () => {
			const { onFilesDropped } = setup();
			const zone = screen.getByRole('button', { name: /Fotos hinzufügen/i });
			fireEvent.drop(zone, { dataTransfer: { files: makeFiles(6) } });

			expect(onFilesDropped).not.toHaveBeenCalled();
			const alert = screen.getByRole('alert');
			expect(alert.textContent).toMatch(/nur noch 5 weitere Fotos/i);
			expect(alert.textContent).toMatch(/wähle weniger Fotos/i);
		});

		it('accepts dropped files within the limit', () => {
			const { onFilesDropped } = setup();
			const zone = screen.getByRole('button', { name: /Fotos hinzufügen/i });
			const files = makeFiles(3);
			fireEvent.drop(zone, { dataTransfer: { files } });

			expect(onFilesDropped).toHaveBeenCalledWith(files);
			expect(screen.queryByRole('alert')).toBeNull();
		});

		it('preserves multi-file wizard promotion for multi-group flows', () => {
			const onMultiFileSelection = vi.fn();
			const { onPhotoSelect, fileInputRef } = setup({ onMultiFileSelection });
			const files = makeFiles(6);
			fireEvent.change(fileInputRef.current!, { target: { files } });

			expect(onMultiFileSelection).toHaveBeenCalledWith(files);
			expect(onPhotoSelect).not.toHaveBeenCalled();
			expect(screen.queryByRole('alert')).toBeNull();
		});

		it('preserves multi-file wizard promotion on drop for multi-group flows', () => {
			const onMultiFileSelection = vi.fn();
			const { onFilesDropped } = setup({ onMultiFileSelection });
			const zone = screen.getByRole('button', { name: /Fotos hinzufügen/i });
			const files = makeFiles(6);
			fireEvent.drop(zone, { dataTransfer: { files } });

			expect(onMultiFileSelection).toHaveBeenCalledWith(files);
			expect(onFilesDropped).not.toHaveBeenCalled();
			expect(screen.queryByRole('alert')).toBeNull();
		});
	});

	describe('analyzing state', () => {
		it('does not apply ai-photo-shimmer class to thumbnails during analysis', () => {
			const file = new File(['img'], 'photo.png', { type: 'image/png' });
			setup({
				photos: [file],
				photoPreviews: ['blob:preview-1'],
				analyzing: true,
			});
			const img = screen.getByAltText('Vorschau 1');
			expect(img.closest('.ai-photo-shimmer')).toBeNull();
		});

		it('hides remove button during analysis', () => {
			const file = new File(['img'], 'photo.png', { type: 'image/png' });
			setup({
				photos: [file],
				photoPreviews: ['blob:preview-1'],
				analyzing: true,
			});
			expect(screen.queryByRole('button', { name: /Foto 1 entfernen/i })).toBeNull();
		});
	});
});
