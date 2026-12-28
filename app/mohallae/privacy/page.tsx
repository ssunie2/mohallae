import type { ReactNode } from "react";
import type { Metadata } from "next";
import styles from "../mohallae.module.css";
import { BUSINESS } from "@/lib/business";
import { CONTACT_EMAIL, langFrom, type Lang, type Pair } from "../content";
import BusinessInfo from "../_components/BusinessInfo";
import SubHeader from "../_components/SubHeader";
import { Footer } from "../_components/MoreSections";

/**
 * 개인정보 처리방침 — 새 디자인 (/mohallae/privacy).
 *
 * 예전 화면(app/privacy)의 글을 **한 글자도 바꾸지 않고** 옮겼다. 바꾼 것은 모양뿐이다.
 * 다른 곳은 하나 — 8장 연락처에 개인정보 보호 담당과 사업자 정보를 채웠다 (2026-12-27).
 * 그 뒤로 결제(1·3·4장)와 민감정보 동의·보관 기간(1·2·3·4·5장, 2026-12-29)은 이 화면에만 고쳤다.
 * 예전 화면은 주소가 이리로 넘어와서(next.config.ts) 열리지 않는다. 다시 열려면 글부터 맞춰야 한다.
 * 기간을 바꾸면 동의 칸(plan/_flow/copy.ts 의 consent), 결제 화면, 링크 보관 안내(keepLink)도 같이 바꾼다.
 * 예전 화면의 t({ ko, en }) 자리가 여기서는 pick({ ko, en }) 이다 — 순서도 같아서 두 파일을 나란히 놓고 대조할 수 있다.
 * 법적 문장을 고칠 일이 생기면 예전 화면이 남아 있는 동안은 두 파일을 같이 고친다.
 *
 * 언어는 주소로 정한다 (?lang=en → 영어). t() 는 주소를 모르므로 쓰지 않는다.
 */

// 사업자 정보(상호·대표자·등록번호 …)는 lib/business.ts 한 곳에서 바꾼다.
// 메일 주소는 content.ts 의 CONTACT_EMAIL 한 곳에서 바꾼다 (취소·환불 규정과 같이 쓴다)
const CONTACT = CONTACT_EMAIL;
const UPDATED = "29 December 2026";

const TITLE: Pair<string> = { ko: "개인정보 처리방침", en: "Privacy Policy" };
const DESCRIPTION: Pair<string> = {
  ko: "무엇을 받는지, 왜 받는지, 얼마나 두는지, 어떻게 지우는지.",
  en: "What we collect, why, how long we keep it, and how to have it deleted.",
};

export async function generateMetadata({ searchParams }: PageProps<"/mohallae/privacy">): Promise<Metadata> {
  const lang = langFrom((await searchParams).lang);
  return { title: `${TITLE[lang]} — mohallae`, description: DESCRIPTION[lang] };
}

/** 아홉 절의 제목 — 목차와 본문이 같이 쓴다. 키는 주소의 # 자리 이름이라 언어가 바뀌어도 같다 */
const SECTIONS = {
  collect: { ko: "1. 무엇을 받는지", en: "1. What we collect" },
  sensitive: { ko: "2. 식이·접근성 답", en: "2. Dietary and accessibility answers" },
  sharing: { ko: "3. 또 누가 보는지", en: "3. Who else sees it" },
  retention: { ko: "4. 얼마나 보관하는지", en: "4. How long we keep it" },
  rights: { ko: "5. 요청하실 수 있는 것", en: "5. What you can ask us to do" },
  security: { ko: "6. 안전하게 지키는 법", en: "6. Keeping it safe" },
  children: { ko: "7. 아동", en: "7. Children" },
  contact: { ko: "8. 연락처", en: "8. Who to contact" },
  changes: { ko: "9. 변경", en: "9. Changes" },
};
type SectionId = keyof typeof SECTIONS;

const collected: { when: Pair<string>; where: string; items: Pair<string[]>; note?: Pair<string> }[] = [
  {
    when: { ko: "무료 초안을 요청하실 때", en: "When you ask for a free draft" },
    where: "/plan",
    items: {
      ko: [
        "한국 어디를 가시는지, 출발일, 기간, 인원",
        "1인 예산과 통화, 여행 스타일, 동행, 관심사",
        "따로 동의하신 때에만 식이·접근성 답 (할랄, 알레르기, 휠체어 등)",
        "초안을 받으실 언어",
        "생성된 초안 자체",
      ],
      en: [
        "Where in Korea you want to go, your start date, how many days, how many travellers",
        "Budget per person and currency, travel styles, who you're travelling with, interests",
        "Dietary or accessibility answers (halal, an allergy, a wheelchair and so on), only if you separately agree",
        "The language you want the draft written in",
        "The draft itself, once it is generated",
      ],
    },
    note: { ko: "이 단계에서는 이름도 연락처도 받지 않습니다. 결제하시기 전까지 초안은 특정인과 연결되지 않습니다. 전체 일정을 결제하시면 그 초안은 주문에 적으신 이메일과 이어집니다.", en: "We do not ask for your name or contact details at this step. Until you pay, a draft is not linked to you. If you buy the full plan, that draft becomes linked to the email address on your order." },
  },
  {
    when: { ko: "예전에 전체 일정을 신청하신 분", en: "If you requested a full plan in the past" },
    where: "/plan/[id]/consult",
    items: {
      ko: [
        "이름과 이메일 주소",
        "적어주신 경우에 한해 메신저 아이디(카카오톡·왓츠앱·라인)",
        "내용란에 적으신 것",
        "보고 계시던 초안에 대한 참조",
      ],
      en: [
        "Your name and email address",
        "A messenger ID (KakaoTalk, WhatsApp or LINE), if you give one",
        "Anything you write in the message box",
        "A reference to the draft you were looking at",
      ],
    },
    note: { ko: "이 신청 화면은 닫혔고 지금은 받지 않습니다. 그때 신청하신 분의 정보만 남아 있습니다.", en: "That request form is closed and we no longer collect this. We only hold what was sent to us back then." },
  },
  {
    when: { ko: "전체 일정을 결제하실 때", en: "When you pay for a full plan" },
    where: "/plan/[id]/checkout",
    items: {
      ko: [
        "이메일 주소",
        "주문 번호와 결제 금액, 토스페이먼츠의 결제 번호",
        "환불 안내에 동의하신 시각, 결제하신 시각, 전체 일정을 처음 여신 시각",
        "결제하신 초안에 대한 참조",
      ],
      en: [
        "Your email address",
        "Your order number, the amount, and Toss Payments' payment number",
        "When you agreed to the refund notice, when you paid, and when you first opened the full plan",
        "A reference to the draft you paid for",
      ],
    },
    note: { ko: "카드 번호는 저희가 받지도 저장하지도 않습니다. 토스페이먼츠의 결제창에 직접 적으십니다.", en: "We never receive or store your card number. You type it directly into the Toss Payments window." },
  },
  {
    when: { ko: "문의 폼이나 메일로 문의하실 때", en: "When you send us a question, by form or by email" },
    where: `/contact · ${CONTACT}`,
    items: { ko: ["이메일 주소", "내용란이나 메일에 적으신 것"], en: ["Your email address", "Anything you write in the message box or in your email"] },
  },
];

const processors: { name: string; role: Pair<string>; where: Pair<string> }[] = [
  {
    name: "Supabase",
    role: { ko: "위 내용을 데이터베이스에 보관", en: "Stores everything above in a database" },
    where: { ko: "대한민국 서울", en: "Seoul, South Korea" },
  },
  {
    name: "Vercel",
    role: { ko: "이 웹사이트를 구동·제공, 여행 정보를 아래 AI 회사로 전달", en: "Runs and serves this website, and passes your trip details to the AI companies below" },
    where: { ko: "대한민국 서울 (서버 기능), AI 로 전달할 때는 국외일 수 있음", en: "Seoul, South Korea (server functions); may be outside Korea when passing details to the AI" },
  },
  {
    name: "Google (Vertex AI)",
    role: { ko: "보내주신 여행 정보로 무료 초안과 전체 일정을 작성", en: "Writes your free draft and full plan from the trip details you submit" },
    where: { ko: "미국", en: "United States" },
  },
  {
    name: "OpenAI",
    role: { ko: "보내주신 여행 정보로 무료 초안과 전체 일정을 작성", en: "Writes your free draft and full plan from the trip details you submit" },
    where: { ko: "미국", en: "United States" },
  },
  {
    name: "Anthropic",
    role: { ko: "보내주신 여행 정보로 무료 초안과 전체 일정을 작성", en: "Writes your free draft and full plan from the trip details you submit" },
    where: { ko: "미국", en: "United States" },
  },
  {
    name: "Toss Payments (토스페이먼츠)",
    role: { ko: "카드 결제 처리와 환불", en: "Processes card payments and refunds" },
    where: { ko: "대한민국", en: "South Korea" },
  },
  {
    name: "Zoho (Zoho Mail)",
    role: { ko: "문의 메일 수신·보관", en: "Receiving and storing inquiry emails" },
    where: { ko: "미국", en: "United States" },
  },
];

export default async function PrivacyPage({ searchParams }: PageProps<"/mohallae/privacy">) {
  const lang = langFrom((await searchParams).lang);
  // 예전 화면의 t() 자리. 주소에서 고른 언어 쪽 글을 꺼낸다
  const pick = <T,>(pair: Pair<T>): T => pair[lang];
  const mail = (
    <a href={`mailto:${CONTACT}`} className={`${styles.textLink} text-[var(--m-ink)]`}>
      {CONTACT}
    </a>
  );

  return (
    <div lang={lang} className={`${styles.page} flex-1`}>
      <SubHeader lang={lang} path="/mohallae/privacy" />

      <main className={`${styles.wrap} pt-14 pb-20 md:pt-20 md:pb-28`}>
        <p className="w-fit rounded-full bg-[var(--m-band)] px-2.5 py-1 text-[11.5px] font-semibold tracking-[0.04em] text-[var(--m-ink-2)]">
          {pick({ ko: "최종 수정", en: "Last updated" })} {UPDATED}
        </p>
        <h1 className="mt-4 text-[clamp(34px,4.2vw,56px)] leading-[1.1] font-extrabold tracking-[-0.02em]">{TITLE[lang]}</h1>
        <p className="mt-5 max-w-[36rem] text-[17px] leading-relaxed text-[var(--m-ink-2)] md:text-[18px]">
          {pick({
            ko: "무엇을 받고, 왜 받고, 또 누가 보고, 얼마나 보관하고, 어떻게 지우는지를 적었습니다. 이해가 안 되는 부분이 있으면 이리로 메일 주세요:",
            en: "This page explains what we collect, why we collect it, who else sees it, how long we keep it, and how to have it deleted. If anything here is unclear, email us at",
          })}{" "}
          {mail}.
        </p>

        {/* 넓은 화면: 왼쪽 목차(따라 내려온다) · 오른쪽 본문. 폰: 목차가 본문 위에 목록으로 */}
        <div className="mt-12 md:mt-16 lg:grid lg:grid-cols-[15rem_minmax(0,780px)] lg:gap-x-16">
          <Contents lang={lang} />

          <div className="mt-12 flex flex-col gap-12 text-[16px] leading-relaxed text-[var(--m-ink-2)] lg:mt-0">
            <Section id="collect" lang={lang}>
              <div className="mt-6 flex flex-col gap-8">
                {collected.map((group) => (
                  <div key={group.where}>
                    <p className="font-semibold text-[var(--m-ink)]">{group.when[lang]}</p>
                    <p className="mt-0.5 text-[13px] text-[var(--m-ink-3)]">{group.where}</p>
                    <Bullets items={group.items[lang]} className="mt-3" />
                    {group.note ? <p className="mt-3 text-[15px] text-[var(--m-ink-3)]">{group.note[lang]}</p> : null}
                  </div>
                ))}
              </div>
              <p className="mt-6">
                {pick({ ko: "광고용 쿠키를 쓰지 않고, 분석·추적 스크립트를 돌리지 않으며, 마케팅 목적으로 정보를 팔거나 넘기지 않습니다.", en: "We do not use cookies for advertising, we do not run analytics or tracking scripts, and we do not sell or share your details with anyone for marketing." })}
              </p>
            </Section>

            {/* 2 — 민감정보 */}
            <Section id="sensitive" lang={lang}>
              <p className="mt-4">
                {pick({ ko: "여행 정보 폼에서는 식이·접근성에서 맞춰야 할 것을 고르실 수 있습니다. 그 답은 종교(예: 할랄)나 건강(예: 견과류 알레르기, 휠체어 이용)을 드러낼 수 있습니다. 둘 다 한국과 유럽 법에서 민감정보로 따로 다루므로, 이 답은 다르게 취급합니다:", en: "In the trip form you can choose dietary or accessibility needs for us to work around. Those answers may reveal your religion (for example halal) or your health (for example a nut allergy or using a wheelchair). Both are treated as sensitive information under Korean and European law, so we handle them differently:" })}
              </p>
              <Bullets
                className="mt-4"
                items={pick({
                  ko: [
                    "그런 답을 고르시면 다른 동의와 묶지 않고 따로 동의를 받습니다. 동의하지 않으셔도 초안은 나옵니다. 그 답만 빠지고, 저희에게 보내지도 저장되지도 않습니다.",
                    "동의하시면 일정이 그 조건을 피해 가도록 Vercel 을 거쳐 구글, OpenAI, Anthropic 중 한 곳 이상의 AI 로 보냅니다. 이메일로 알려주신 경우가 아니면 다른 곳으로 보내지 않습니다.",
                    "일정을 쓰는 것 말고 다른 용도로는 절대 쓰지 않습니다.",
                    "동의는 언제든 거두실 수 있습니다. 아래 주소로 초안 링크와 함께 메일을 주시면 그 답을 지웁니다. 이미 만들어진 일정에는 그 답이 반영된 내용이 남아 있을 수 있어서, 원하시면 그 일정도 지웁니다.",
                    "초안 링크를 받은 사람은 누구나 그 답이 반영된 일정을 볼 수 있습니다. 링크를 보내실 때 참고해 주세요.",
                  ],
                  en: [
                    "If you choose one of these, we ask for your consent separately, not bundled with anything else. If you do not agree, you still get a draft. Only that answer is left out, and it is neither sent to us nor stored.",
                    "With your consent, it is sent through Vercel to the AI of one or more of Google, OpenAI and Anthropic so your itinerary can work around it. Apart from what you send us by email, it is not sent anywhere else.",
                    "It is never used for anything other than writing your itinerary.",
                    "You can withdraw your consent at any time. Email us at the address below with your draft link and we will delete that answer. The itinerary already written may still reflect it, so we will delete the itinerary too if you ask.",
                    "Anyone who has your draft link can see the itinerary that reflects these answers. Please keep that in mind when you share it.",
                  ],
                })}
              />
              <p className="mt-4">
                {pick({
                  ko: "동의를 거두실 때는 이리로 메일 주세요. 메일에는 어떤 답인지 자세히 적지 않으셔도 됩니다. 메일은 Zoho 의 미국 문의 메일함에 저장됩니다:",
                  en: "To withdraw your consent, email us here. You do not need to describe the answer itself. Emails are stored in our Zoho inquiry mailbox in the United States:",
                })}{" "}
                {mail}
              </p>
            </Section>

            <Section id="sharing" lang={lang}>
              <p className="mt-4">
                {pick({ ko: "이 서비스를 운영하는 데 일곱 곳을 씁니다. 각자 맡은 부분을 제공하기 위해서만 정보를 다룹니다.", en: "We use seven companies to run this service. They only handle your details in order to provide their part of it." })}
              </p>
              {/* 표가 자리보다 넓어지면(아주 좁은 폰, 글자 확대) 가로로 밀어 본다. 390 폭 폰에서는 세 칸이 다 들어간다 */}
              <div className="mt-5 overflow-x-auto">
                <table className="w-full border-collapse text-left text-[15px] leading-snug">
                  <thead>
                    <tr className="border-b border-[var(--m-line)]">
                      <th scope="col" className="py-2.5 pr-5 text-left text-[12px] font-semibold text-[var(--m-ink-3)]">
                        {pick({ ko: "회사", en: "Company" })}
                      </th>
                      <th scope="col" className="py-2.5 pr-5 text-left text-[12px] font-semibold text-[var(--m-ink-3)]">
                        {pick({ ko: "하는 일", en: "What it does" })}
                      </th>
                      <th scope="col" className="py-2.5 text-left text-[12px] font-semibold text-[var(--m-ink-3)]">
                        {pick({ ko: "위치", en: "Where" })}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {processors.map((p) => (
                      <tr key={p.name} className="border-b border-[var(--m-line)] align-top">
                        <th scope="row" className="py-3.5 pr-5 text-left font-semibold text-[var(--m-ink)]">
                          {p.name}
                        </th>
                        <td className="py-3.5 pr-5">{p.role[lang]}</td>
                        <td className="py-3.5">{p.where[lang]}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-5">
                {pick({ ko: "AI 가 일정을 쓰는 동안 여행 정보가 한국 밖으로 나갑니다. 보통 한 회사로 보내고, 그곳이 답하지 못하면 다음 회사로 보냅니다. 요청을 처리한 뒤 내용을 보관하지 않고 AI 학습에도 쓰지 않기로 한 경로로만 보내도록 설정했습니다. 다만 같은 내용을 빨리 처리하려고 짧은 시간 임시로 가지고 있을 수 있습니다. 또 AI 회사가 악용이나 안전 문제로 검토할 대상이라고 표시한 요청은 이 설정과 관계없이 그 회사의 정책대로 처리하고 보관하며, 그 장소가 미국 밖일 수 있습니다. 이름·이메일·메신저 아이디는 AI 회사로 보내지 않습니다 — 이 사이트에서 받은 것은 서울에 있는 저희 데이터베이스에 저장됩니다. 다만 메일로 보내주신 내용은 Zoho 의 미국 메일함에 저장됩니다.", en: "Your trip details leave Korea when the AI writes your itinerary. We normally send them to one company, and to the next one if it cannot answer. We only use routes that commit to not keeping the content after the request and not training AI on it, although a provider may hold it briefly in a temporary cache. If an AI company flags a request for abuse or safety review, it handles and keeps that request under its own policies regardless of these settings, and this may happen outside the United States. Your name, email and messenger ID are never sent to the AI companies — what you submit on this site is stored in our database in Seoul. Anything you send us by email, however, is stored in our Zoho mailbox in the United States." })}
              </p>
              <p className="mt-5">
                {pick({ ko: "한국 밖으로 보내는 정보를 정리하면 이렇습니다.", en: "In short, this is what leaves Korea:" })}
              </p>
              <Bullets
                className="mt-4"
                items={pick({
                  ko: [
                    "보내는 정보: AI 회사와 Vercel에는 여행 정보 폼에 적거나 고르신 것 전부(여행지, 출발일, 기간, 인원, 예산, 취향, 언어, 동의하신 식이·접근성 답 등)를 보냅니다. 전체 일정을 만들 때는 무료 초안의 내용도 함께 보냅니다. Zoho에는 메일 주소와 메일에 적으신 내용이 저장됩니다.",
                    "보내는 때와 방법: AI 회사와 Vercel에는 일정을 만들 때마다 암호화된 인터넷 연결로 보냅니다. Zoho에는 저희에게 메일을 보내실 때 저장됩니다.",
                    "받는 회사의 개인정보 문의처: Vercel privacy@vercel.com, Google googlekrsupport@google.com, OpenAI privacy@openai.com, Anthropic privacy@anthropic.com, Zoho privacy@zohocorp.com",
                    "AI 회사와 Vercel이 가지고 있는 기간: 일정을 쓰는 동안만입니다. 바로 위에 적은 임시 보관과 악용·안전 검토는 예외입니다.",
                    "거부하는 방법: 여행 정보 폼을 보내지 않으시면 됩니다. 그러면 일정을 만들어 드릴 수 없습니다. 식이·접근성 답만 동의하지 않으셔도 되고, 그러면 일정에 그 조건이 반영되지 않습니다. Zoho에 저장되는 것을 원하지 않으시면 메일을 보내지 않으시면 됩니다. 그러면 메일로 문의하실 수 없습니다.",
                  ],
                  en: [
                    "What is sent: Vercel and the AI companies receive everything you enter or choose in the trip form (such as destination, start date, number of days, travellers, budget, preferences, language, and any dietary or accessibility answers you agreed to). When a full plan is made, your free draft is sent too. Zoho stores your email address and what you write in your email.",
                    "When and how: details go to Vercel and the AI companies each time an itinerary is made, over an encrypted internet connection. Zoho stores your email when you send it to us.",
                    "Privacy contacts at these companies: Vercel privacy@vercel.com, Google googlekrsupport@google.com, OpenAI privacy@openai.com, Anthropic privacy@anthropic.com, Zoho privacy@zohocorp.com",
                    "How long Vercel and the AI companies keep it: only while your itinerary is being written, apart from the temporary cache and the abuse and safety reviews described just above.",
                    "How to refuse: do not submit the trip form. We then cannot make you an itinerary. You can also decline consent for only the dietary and accessibility answers, and your itinerary will not take them into account. If you do not want anything stored at Zoho, do not email us. You then cannot reach us by email.",
                  ],
                })}
              />
            </Section>

            <Section id="retention" lang={lang}>
              <div className="mt-5 overflow-x-auto">
                <table className="w-full border-collapse border-t border-[var(--m-line)] text-left text-[15px] leading-snug">
                  <tbody>
                    {pick({
                      ko: [
                        ["결제하지 않은 무료 초안", "만들어진 날로부터 12개월"],
                        ["결제하신 전체 일정과 그 초안", "여행이 끝나고 1년"],
                        ["예전의 전체 일정 신청", "마지막으로 연락한 뒤 3년"],
                        ["주문·결제 기록", "5년 (전자상거래법 시행령 제6조)"],
                        ["결제를 마치지 않은 주문", "12개월"],
                        ["문의 폼과 메일로 보내신 질문", "1년"],
                        ["환불 요청·불만·분쟁을 처리한 기록", "3년 (전자상거래법 시행령 제6조)"],
                      ],
                      en: [
                        ["Free drafts you have not paid for", "12 months from the day it was created"],
                        ["Full plans you paid for, and their drafts", "1 year after your trip ends"],
                        ["Past full plan requests", "3 years after we last spoke"],
                        ["Order and payment records", "5 years (Korean E-Commerce Act, Enforcement Decree Article 6)"],
                        ["Orders where payment was not completed", "12 months"],
                        ["Questions sent through the contact form or by email", "1 year"],
                        ["Records of handling refund requests, complaints and disputes", "3 years (Korean E-Commerce Act, Enforcement Decree Article 6)"],
                      ],
                    }).map(([what, how]) => (
                      <tr key={what} className="border-b border-[var(--m-line)] align-top">
                        <th scope="row" className="py-3.5 pr-5 text-left font-semibold text-[var(--m-ink)] md:w-2/5">
                          {what}
                        </th>
                        <td className="py-3.5">{how}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-5">
                {pick({ ko: "그 뒤에는 지웁니다. 법이 더 오래 보관하도록 정한 기록은 그 기록만 남기고 나머지는 남기지 않습니다.", en: "After that we delete it. If the law requires us to keep a record for longer, we keep only that record and nothing else." })}
              </p>
            </Section>

            <Section id="rights" lang={lang}>
              <p className="mt-4">
                {pick({ ko: "아래 주소로 메일 주시면", en: "Email" })} {mail}{" "}
                {pick({ ko: "다음 중 무엇이든 무료로, 30일 안에 처리해 드립니다:", en: "and we will do any of these, free, within 30 days:" })}
              </p>
              <Bullets
                className="mt-4"
                items={pick({
                  ko: [
                    "보관 중인 손님 정보 전부를 사본으로 보내드립니다",
                    "잘못된 내용을 바로잡습니다",
                    "보관 중인 손님 정보를 전부 지웁니다",
                    "정보 사용을 멈추고, 법이 남기라고 한 것만 남깁니다",
                  ],
                  en: [
                    "Send you a copy of everything we hold about you",
                    "Correct anything that is wrong",
                    "Delete everything we hold about you",
                    "Stop using your details and keep them only where the law says we must",
                  ],
                })}
              />
              <p className="mt-4">
                {pick({ ko: "결제하지 않은 무료 초안은 메일을 주실 필요가 없습니다 — 링크를 그만 쓰시면 됩니다. 12개월 뒤 자동으로 지워지고 이름이나 이메일과 연결되어 있지도 않습니다. 결제하신 전체 일정과 그 초안은 주문의 이메일과 이어져 있습니다. 여행이 끝나고 1년이 되기 전에 지우고 싶으시면 메일 주세요.", en: "To delete a free draft you have not paid for, you do not need to email us — just stop using the link. It is deleted automatically after 12 months and is not connected to your name or email. A full plan you paid for and its draft are connected to the email address on your order. If you want them deleted sooner than 1 year after your trip ends, email us." })}
              </p>
            </Section>

            <Section id="security" lang={lang}>
              <p className="mt-4">
                {pick({ ko: "데이터베이스는 저희 서버에서만 닿을 수 있고 손님 브라우저에서는 절대 닿지 않습니다. 관리자 화면은 비밀번호로 잠겨 있습니다. 모든 통신은 암호화된 연결을 지납니다. 문제가 생겨 정보가 노출되면 지체 없이 손님과 한국 당국에 알립니다.", en: "The database can only be reached by our own server, never from your browser. Our admin screen is behind a password. Everything travels over an encrypted connection. If something goes wrong and your details are exposed, we will tell you and the Korean authorities without delay." })}
              </p>
            </Section>

            <Section id="children" lang={lang}>
              <p className="mt-4">
                {pick({ ko: "이 서비스는 성인을 위한 것입니다. 만 14세 미만의 정보를 알면서 수집하지 않습니다. 아동이 정보를 보냈다고 생각되시면 메일 주시면 지우겠습니다.", en: "This service is for adults. We do not knowingly collect details from anyone under 14. If you believe a child has sent us their details, email us and we will delete them." })}
              </p>
            </Section>

            <Section id="contact" lang={lang}>
              <p className="mt-4">
                {pick({ ko: "개인정보 보호 담당", en: "Privacy contact" })}: {BUSINESS.name[lang]} — {mail}
              </p>
              <BusinessInfo lang={lang} className="mt-4 flex-col" />
              <p className="mt-4">
                {pick({ ko: "저희가 문제를 해결해 드리지 못하면 한국인터넷진흥원 개인정보 침해신고센터(privacy.go.kr, 118)에, 유럽이나 영국에 계시면 해당 국가의 개인정보 감독기구에 신고하실 수 있습니다.", en: "If we do not resolve your concern, you can complain to the Korea Internet & Security Agency Privacy Center (privacy.go.kr, 118) or, if you are in Europe or the UK, to your national data protection authority." })}
              </p>
            </Section>

            <Section id="changes" lang={lang}>
              <p className="mt-4">
                {pick({ ko: "정보를 다루는 방식이 바뀌면 이 페이지를 고치고 맨 위 날짜를 바꿉니다. 중요한 변경이고 이메일을 알고 있으면 따로 알려드립니다.", en: "If we change how we handle your details, we will update this page and change the date at the top. If the change is significant and we have your email, we will tell you." })}
              </p>
            </Section>
          </div>
        </div>
      </main>

      <Footer lang={lang} />
    </div>
  );
}

/** 한 절. 위에 얇은 줄을 긋고 번호 붙은 제목을 단다 (첫 절은 줄 없이 목차와 나란히 시작한다) */
function Section({ id, lang, children }: { id: SectionId; lang: Lang; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-8 border-t border-[var(--m-line)] pt-10 first:border-t-0 first:pt-0 md:pt-12">
      <h2 className="text-[22px] leading-snug font-bold tracking-[-0.01em] text-[var(--m-ink)] md:text-[24px]">
        {SECTIONS[id][lang]}
      </h2>
      {children}
    </section>
  );
}

/** 목차. 넓은 화면에서는 왼쪽 칸에 붙어 따라 내려오고(sticky), 폰에서는 본문 위에 놓인다 */
function Contents({ lang }: { lang: Lang }) {
  return (
    <nav
      aria-labelledby="privacy-contents"
      className="rounded-[16px] bg-[var(--m-band)] px-5 py-4 lg:sticky lg:top-8 lg:self-start lg:rounded-none lg:bg-transparent lg:p-0"
    >
      <p id="privacy-contents" className="text-[12px] font-semibold text-[var(--m-ink-3)]">
        {lang === "ko" ? "목차" : "Contents"}
      </p>
      <ol className="mt-2.5 flex flex-col gap-1.5 text-[14.5px] leading-snug">
        {(Object.keys(SECTIONS) as SectionId[]).map((id) => (
          <li key={id}>
            <a
              href={`#${id}`}
              className={`${styles.navLink} ${styles.navLinkDark} text-[var(--m-ink-2)] hover:text-[var(--m-ink)]`}
            >
              {SECTIONS[id][lang]}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** 점 목록. 점은 글 첫 줄의 가운데 높이에 맞춘다 */
function Bullets({ items, className = "" }: { items: string[]; className?: string }) {
  return (
    <ul className={`flex flex-col gap-2 ${className}`}>
      {items.map((item) => (
        <li key={item} className="flex gap-3.5">
          <span aria-hidden="true" className="mt-[0.68em] size-[5px] flex-none rounded-full bg-[var(--m-ink-3)]" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}
