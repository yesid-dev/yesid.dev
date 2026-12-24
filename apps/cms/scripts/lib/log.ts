const PREFIX = '[export-fallbacks]';

export const log = {
	info: (message: string) => console.log(PREFIX, message),
	warn: (message: string) => console.warn(PREFIX, '[warn]', message),
	error: (message: string) => console.error(PREFIX, '[error]', message),
};
