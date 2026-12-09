/* 배포 설정 — Supabase 공개 키(anon / publishable)는 브라우저에 노출돼도 되는 키예요.
   실제 데이터 접근은 supabase/schema.sql 의 함수와 "동기화 코드"로만 가능해요. */
window.TRIP_CONFIG = {
  supabaseUrl: 'https://uieewficbwyrcvwjsdvh.supabase.co',
  supabaseKey: 'sb_publishable_s7_8oLGsu9nzsbiic-z-yQ_WcFouNBF',
  siteUrl: 'https://ms63-v0.github.io/fukuoka-trip/',
  // 구글 로그인: README의 '구글 로그인 켜기' 설정(구글 클라우드 + Supabase + accounts.sql)을 마친 뒤 true로 바꾸세요.
  googleLogin: true,
  // 계정별 분리: 처음부터 이 앱을 쓰던 기기 데이터(예전 후쿠오카 여행 등)의 주인 계정 id (Supabase Auth 사용자 id).
  // 다른 계정으로 로그인하면 그 기기 데이터는 보이지 않고, 계정마다 빈 목록에서 시작해요.
  ownerUid: '90451681-6ba6-4a37-a2f8-9f0346f6b035',
};
