import { sanity, parseGallery } from '$lib/sanity.js';
import { loadLayoutData } from '$lib/layoutData.js';

const QUERY = `{
  "mainGallery": *[_type == "gallery" && name == "Main"][0] {
    _id,
    name,
    images[] {
      image,
      caption
    }
  }
}`;

export async function load() {
	const [{ mainGallery }, layoutData] = await Promise.all([sanity.fetch(QUERY), loadLayoutData()]);
	return {
		...layoutData,
		mainGallery: parseGallery(mainGallery).images.slice(0, 9)
	};
}
