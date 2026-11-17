import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { LandingAlbum, LandingAlbumDetail, LandingGalleryImage } from '../../../core/models/api.models';
import { LandingService } from '../../../core/services/landing.service';
import { FileUrlService } from '../../../core/services/file-url.service';
import { SeoService } from '../../../core/services/seo.service';
import { NotFoundService } from '../../../core/services/not-found.service';
import { SITE_ORIGIN, WEBSITE_ID, churchRef } from '../../../core/services/site-graph';
import { AppIcon } from '../../../shared/components/app-icon/app-icon';
import { ImageViewerComponent, ViewerImage } from '../../../shared/dialogs/image-viewer/image-viewer';

// 앨범 하나 — 사진 전부를 벽돌 쌓기(세로 비율 그대로)로 보이고, 누르면 공용 전체 보기.
// 아래에는 앞뒤 앨범으로 이어지는 길을 둔다(목록 순서 = 최근에 올린 순).
@Component({
  selector: 'app-view-gallery-album',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, AppIcon, ImageViewerComponent],
  templateUrl: './view-gallery-album.html',
  styleUrl: './view-gallery-album.css',
})
export class ViewGalleryAlbumComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly landing = inject(LandingService);
  protected readonly fileUrl = inject(FileUrlService);
  private readonly seo = inject(SeoService);
  private readonly notFound = inject(NotFoundService);

  readonly album = signal<LandingAlbumDetail | null>(null);
  readonly albums = signal<LandingAlbum[]>([]);
  readonly loading = signal(true);

  readonly images = computed(() => (this.album()?.images ?? []).filter((image) => image.file_url));

  readonly neighbors = computed(() => {
    const list = this.albums();
    const index = list.findIndex((item) => item.id === this.album()?.id);
    if (index < 0) return { newer: null, older: null };
    return { newer: list[index - 1] ?? null, older: list[index + 1] ?? null };
  });

  // 사진 비율 — 불러오기 전엔 3:2 로 자리를 잡고, 다 불러오면 실제 비율로 줄을 다시 맞춘다
  private readonly ratios = signal<Record<number, number>>({});
  ratio(image: { id: number }): number {
    return this.ratios()[image.id] ?? 1.5;
  }
  measure(id: number, event: Event): void {
    const img = event.target as HTMLImageElement;
    if (!img.naturalWidth || !img.naturalHeight) return;
    // 아주 길쭉한 사진이 줄을 망치지 않도록 0.5~2.4 사이로 묶는다
    const r = Math.min(2.4, Math.max(0.5, Math.round((img.naturalWidth / img.naturalHeight) * 100) / 100));
    if (this.ratios()[id] !== r) this.ratios.update((map) => ({ ...map, [id]: r }));
  }

  readonly viewerOpen = signal(false);
  readonly viewerIndex = signal(0);
  readonly viewerImages = computed<ViewerImage[]>(() => {
    const title = this.album()?.title ?? '앨범';
    return this.images().map((image, i) => ({
      url: this.fileUrl.original(image.file_url),
      alt: image.description || `${title} 사진 ${i + 1}`,
      caption: title,
      description: image.description ?? null,
    }));
  });

  constructor() {
    // 같은 컴포넌트에서 앞뒤 앨범으로 옮겨 갈 때도 다시 읽는다
    this.route.paramMap.subscribe((params) => void this.load(Number(params.get('id'))));
  }

  private async load(id: number): Promise<void> {
    this.loading.set(true);
    this.viewerOpen.set(false);
    if (!Number.isInteger(id) || id <= 0) {
      this.album.set(null);
      this.loading.set(false);
      this.notFound.mark('갤러리', `/gallery/${this.route.snapshot.paramMap.get('id') ?? ''}`);
      return;
    }
    const [album, albums] = await Promise.all([
      firstValueFrom(this.landing.getAlbum(id)),
      this.albums().length ? Promise.resolve(this.albums()) : firstValueFrom(this.landing.getAlbums()),
    ]);
    this.album.set(album);
    this.albums.set(albums);
    this.loading.set(false);

    if (!album) {
      this.notFound.mark('갤러리', `/gallery/${id}`);
      return;
    }
    const count = album.image_count || album.images.length;
    const description = (
      album.description?.trim() ||
      `${this.dateLabel(album.gallery_date)} {{ORG_NAME}} 「${album.title ?? ''}」 사진 ${count}장`
    )
      .replace(/\s+/g, ' ')
      .slice(0, 120);
    const url = `${SITE_ORIGIN}/gallery/${album.id}`;
    const photos = album.images.filter((image) => /^https?:/.test(image.file_url ?? ''));
    const cover = photos.find((image) => image.is_gallery_cover) ?? photos[0];
    this.seo.apply({
      title: `${album.title ?? '앨범'} · 갤러리`,
      description,
      path: `/gallery/${album.id}`,
      image: `/og/gallery/${album.id}.png`,
      // 사진 앨범 — 각 사진의 설명(있으면)까지 밝혀 이미지 검색에 잡히게 한다
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'ImageGallery',
        '@id': `${url}#gallery`,
        name: album.title ?? '앨범',
        description,
        url,
        inLanguage: 'ko-KR',
        datePublished: album.gallery_date ?? undefined,
        author: churchRef,
        publisher: churchRef,
        isPartOf: { '@id': WEBSITE_ID },
        numberOfItems: count,
        image: photos.slice(0, 30).map((image, i) => ({
          '@type': 'ImageObject',
          contentUrl: image.file_url,
          thumbnailUrl: image.thumb_url ?? undefined,
          caption: image.description?.trim() || `${album.title ?? '앨범'} 사진 ${i + 1}`,
          creditText: '{{ORG_NAME}}',
          copyrightHolder: churchRef,
        })),
      },
    });
  }

  open(index: number): void {
    this.viewerIndex.set(index);
    this.viewerOpen.set(true);
  }

  thumbUrl(image: LandingGalleryImage): string {
    return image.thumb_url ?? this.fileUrl.medium(image.file_url);
  }

  coverUrl(album: LandingAlbum): string {
    return album.cover?.thumb_url ?? this.fileUrl.medium(album.cover?.file_url);
  }

  dateLabel(value: string | null | undefined): string {
    if (!value) return '';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '';
    return `${d.getUTCFullYear()}. ${String(d.getUTCMonth() + 1).padStart(2, '0')}. ${String(d.getUTCDate()).padStart(2, '0')}`;
  }
}
