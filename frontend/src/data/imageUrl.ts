import images from './storageImages';
import './storageImages.css';

export function imageUrl(source: string): string {
  const products: Record<string, string> = images.products;
  const assets: Record<string, string> = images.assets;
  return products[source] ?? assets[source] ?? source;
}
