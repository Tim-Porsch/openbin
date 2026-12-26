import { Camera, Image, X } from 'lucide-react';
import { useState } from 'react';
import { MAX_AI_PHOTOS } from '@/features/ai/aiConstants';
import { useTerminology } from '@/lib/terminology';
import { cn, focusRing } from '@/lib/utils';

interface PhotoUploadSectionProps {
	photos: File[];
	photoPreviews: string[];
	onPhotoSelect: (e: React.ChangeEvent<HTMLInputElement>) => void;
	onRemovePhoto: (index: number) => void;
	onCameraClick?: () => void;
	onFilesDropped?: (files: File[]) => void;
	onMultiFileSelection?: (files: File[]) => void;
	analyzing: boolean;
	fileInputRef: React.RefObject<HTMLInputElement | null>;
}

export function PhotoUploadSection({
	photos,
	photoPreviews,
	onPhotoSelect,
	onRemovePhoto,
	onCameraClick,
	onFilesDropped,
	onMultiFileSelection,
	analyzing,
	fileInputRef,
}: PhotoUploadSectionProps) {
	const t = useTerminology();
	const [isDragging, setIsDragging] = useState(false);
	const [selectionError, setSelectionError] = useState<string | null>(null);

	function handleRemovePhoto(index: number) {
		setSelectionError(null);
		onRemovePhoto(index);
	}

	function validateSingleBinSelection(files: File[]): boolean {
		const remaining = MAX_AI_PHOTOS - photos.length;
		if (remaining <= 0) {
			setSelectionError(
				`Fotolimit erreicht (${MAX_AI_PHOTOS} pro ${t.bin}). Entferne ein Foto, bevor du weitere hinzufügst.`
			);
			return false;
		}
		if (files.length > remaining) {
			setSelectionError(
				`Es können nur noch ${remaining} ${remaining === 1 ? 'weiteres Foto' : 'weitere Fotos'} hinzugefügt werden (Limit ${MAX_AI_PHOTOS} pro ${t.bin}). Du hast ${files.length} ausgewählt – wähle weniger Fotos.`
			);
			return false;
		}
		setSelectionError(null);
		return true;
	}

	function handleDragOver(e: React.DragEvent<HTMLDivElement>) {
		e.preventDefault();
		setIsDragging(true);
	}

	function handleDragLeave() {
		setIsDragging(false);
	}

	function handleDrop(e: React.DragEvent<HTMLDivElement>) {
		e.preventDefault();
		setIsDragging(false);
		const files = Array.from(e.dataTransfer.files).filter((f) =>
			f.type.startsWith('image/')
		);
		if (files.length === 0) return;
		if (files.length >= 2 && onMultiFileSelection) {
			onMultiFileSelection(files);
		} else if (validateSingleBinSelection(files)) {
			onFilesDropped?.(files);
		}
	}

	const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
		const files = Array.from(e.target.files ?? []);
		if (files.length >= 2 && onMultiFileSelection) {
			onMultiFileSelection(files);
			// Reset the input so re-selecting the same files re-fires the change.
			e.target.value = '';
			return;
		}
		if (!validateSingleBinSelection(files)) {
			// Reset the input so the user can reselect fewer files (including the same ones).
			e.target.value = '';
			return;
		}
		onPhotoSelect(e);
	};

	return (
		<div className="space-y-2">
			<input
				ref={fileInputRef as React.RefObject<HTMLInputElement>}
				type="file"
				accept="image/*"
				multiple
				className="hidden"
				onChange={handleFileInputChange}
			/>

			{photos.length === 0 ? (
				<div className="grid gap-3 sm:grid-cols-2">
					{onCameraClick && (
						<button
							type="button"
							onClick={onCameraClick}
							className={cn(focusRing, 'flex items-center justify-center gap-2 rounded-[var(--radius-md)] bg-[var(--accent)] px-4 py-4 text-base font-semibold text-[var(--text-on-accent)] hover:bg-[var(--accent-hover)] sm:flex-col')}
						>
							<Camera className="size-5 sm:size-7" />
							Kamera öffnen
						</button>
					)}
				{/* biome-ignore lint/a11y/useSemanticElements: keyboard accessible drag-and-drop target */}
				<div
					role="button"
					tabIndex={0}
					aria-label="Fotos hinzufügen"
					onDragOver={handleDragOver}
					onDragLeave={handleDragLeave}
					onDrop={handleDrop}
					onClick={() => fileInputRef.current?.click()}
					onKeyDown={(e) => {
						if (e.key === 'Enter' || e.key === ' ') {
							e.preventDefault();
							fileInputRef.current?.click();
						}
					}}
					className={cn(
						'flex items-center justify-center gap-2 rounded-[var(--radius-md)] border border-dashed p-4 transition-colors text-center cursor-pointer sm:flex-col',
						!onCameraClick && 'sm:col-span-2',
						focusRing,
						isDragging
							? 'border-[var(--accent)] bg-[var(--accent)]/5 text-[var(--accent)]'
							: 'border-[var(--border-subtle)] text-[var(--text-tertiary)] hover:border-[var(--accent)] hover:text-[var(--accent)] active:border-[var(--accent)] active:bg-[var(--accent)]/5 active:text-[var(--accent)]'
					)}
				>
					<Image className="size-5 sm:size-7" />
					<div>
						<p className="text-[14px] font-medium">
							<span className="sm:hidden">Aus Galerie hinzufügen</span>
							<span className="hidden sm:inline">Ziehen &amp; ablegen oder klicken, um Fotos hinzuzufügen</span>
						</p>
					</div>
				</div>
				</div>
			) : (
				<div className="space-y-2">
					<div className={cn('grid gap-2', photos.length === 1 ? 'grid-cols-1' : 'grid-cols-3 sm:grid-cols-5')}>
						{photoPreviews.map((preview, i) => (
							<div
								// biome-ignore lint/suspicious/noArrayIndexKey: preview blobs have no stable identity
								key={i}
								className={cn('group relative', photos.length === 1 ? 'h-40 sm:h-52' : 'aspect-square')}
							>
								<img
									src={preview}
									alt={`Vorschau ${i + 1}`}
									className={cn('h-full w-full rounded-[var(--radius-md)]', photos.length === 1 ? 'object-contain bg-[var(--bg-input)]' : 'object-cover')}
								/>
								{!analyzing && (
									<button
										type="button"
										onClick={() => handleRemovePhoto(i)}
										aria-label={`Foto ${i + 1} entfernen`}
										className="absolute top-1 right-1 size-9 flex items-center justify-center rounded-[var(--radius-xs)] bg-[var(--overlay-button)] text-white opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 transition-opacity hover:bg-[var(--overlay-button-hover)] hover:text-[var(--destructive)]"
									>
										<X className="h-3.5 w-3.5" />
									</button>
								)}
							</div>
						))}
					</div>
					{photos.length < MAX_AI_PHOTOS && !analyzing && <div className="flex gap-2">
						{onCameraClick && (
							<button
								type="button"
								onClick={onCameraClick}
								className="flex-1 flex items-center justify-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--border-flat)] min-h-[44px] px-4 py-2.5 text-[12px] font-medium text-[var(--text-tertiary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
							>
								<Camera className="h-3.5 w-3.5" />
								Weitere Fotos
							</button>
						)}
						<button
							type="button"
							onClick={() => fileInputRef.current?.click()}
							className="flex-1 flex items-center justify-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--border-flat)] min-h-[44px] px-4 py-2.5 text-[12px] font-medium text-[var(--text-tertiary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
						>
							<Image className="h-3.5 w-3.5" />
							Aus Galerie hinzufügen
						</button>
					</div>}
				</div>
			)}

			{selectionError && (
				<p role="alert" className="text-[12px] text-[var(--destructive)]">
					{selectionError}
				</p>
			)}
		</div>
	);
}
