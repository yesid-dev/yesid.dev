import { writable } from 'svelte/store';
import { persisted } from '@yesid/ui/state';

const stored = persisted<boolean>('animation-paused', false);
export const animationPaused = writable(stored.value);

export function restoreAnimationPause(): void {
	animationPaused.set(stored.value);
}

export function setAnimationPaused(paused: boolean): void {
	stored.value = paused;
	animationPaused.set(paused);
}

export function toggleAnimationPause(): void {
	setAnimationPaused(!stored.value);
}
