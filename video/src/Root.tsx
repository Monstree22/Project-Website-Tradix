import { Composition } from 'remotion';
import { Promo, PROMO_FRAMES } from './Promo';

export const RemotionRoot = () => (
  <>
    {/* Untuk landing page (16:9) */}
    <Composition id="Promo" component={Promo} durationInFrames={PROMO_FRAMES} fps={30} width={1920} height={1080} />
    {/* Untuk Reels / TikTok / Story (9:16) */}
    <Composition id="PromoVertical" component={Promo} durationInFrames={PROMO_FRAMES} fps={30} width={1080} height={1920} />
  </>
);
