/** Encode the committed images again and record their receipt. No CMS access. */
import { refreshMirroredImages } from './lib/mirrored-images';

await refreshMirroredImages();
