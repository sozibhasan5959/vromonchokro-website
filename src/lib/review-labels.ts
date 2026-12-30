import type { Dict } from './dictionary';
import type { ReviewLabels } from '@/components/site/ReviewForm';

export const reviewLabels = (t: Dict): ReviewLabels => ({
  write: t.reviewWrite, title: t.reviewTitle, text: t.reviewText, name: t.name, trip: t.whichTrip, rating: t.reviewRating, story: t.reviewStory, storyPh: t.reviewStoryPh,
  consent: t.reviewConsent, send: t.reviewSend, thanks: t.reviewThanks, needRating: t.reviewNeedRating, needStory: t.reviewNeedStory, required: t.required,
  error: t.serverError, tooMany: t.tooMany, close: t.close, star: t.ratingOf,
});
