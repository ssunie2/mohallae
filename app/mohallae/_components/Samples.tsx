import Image from "next/image";
import Link from "next/link";
import styles from "../landing.module.css";
import { dayOne, nav, planHref, samples, tipLabel, type Lang } from "../content";
import { photo } from "../photos";
import { draftCopy } from "../plan/[id]/copy";
import SamplesMotion from "./SamplesMotion";

const CARD_CLASS = [styles.s1, styles.s2, styles.s3, styles.s4];
// 스크롤할 때 사진이 액자 안에서 흐르는 빠르기 — 카드마다 달라 서로 다른 거리에 떠 있는 것처럼 보인다 (SamplesMotion)
const CARD_DEPTH = [1, 0.55, 1.45, 0.8];
const CARD_SIZES = [
  "(min-width: 1001px) 640px, 100vw",
  "(min-width: 1001px) 320px, (min-width: 641px) 33vw, 100vw",
  "(min-width: 1001px) 320px, (min-width: 641px) 33vw, 100vw",
  "(min-width: 1001px) 540px, (min-width: 641px) 33vw, 100vw",
];

/**
 * 두 번째 섹션 — "초안은 이렇게 생겼습니다" (시안 21-5 배치).
 * 위: 실제 샘플 초안 4개. 누르면 그 초안이 새 결과 화면(/mohallae/plan/[id])으로 열린다.
 * 아래 왼쪽: 무료 초안의 1일차 예시 — 장소 셋과 팁 하나.
 * 아래 오른쪽: 네 번째 샘플 사진과 안내 칸.
 */
export default function Samples({ lang }: { lang: Lang }) {
  return (
    <section id="samples" aria-labelledby="samples-heading" className={styles.wrap}>
      <div className={styles.sh}>
        <h2 id="samples-heading" className={styles.h2}>
          {samples.heading[lang]}
        </h2>
      </div>
      <div className={styles.grid} data-motion-grid>
        {samples.items.map((s, i) => {
          const card = photo(s.photo, lang);
          return (
          <Link
            key={s.id}
            href={`/mohallae/plan/${s.id}${lang === "en" ? "?lang=en" : ""}`}
            className={`${styles.t} ${styles.sample} ${CARD_CLASS[i]}`}
            data-depth={CARD_DEPTH[i]}
          >
            <Image
              src={card.src}
              alt={card.alt}
              fill
              placeholder="blur"
              sizes={CARD_SIZES[i]}
              style={card.position ? { objectPosition: card.position } : undefined}
            />
            <span className={styles.sampleTag}>
              {s.who[lang]}
              <span className="sr-only">
                {" — "}
                {s.title[lang]}. {samples.open[lang]}
              </span>
              <svg viewBox="0 0 18 18" aria-hidden="true">
                <path d="M6.5 3.5 12 9l-5.5 5.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
          </Link>
          );
        })}

        <div className={`${styles.t} ${styles.tLead}`}>
          <div>
            <h3 className={styles.h3}>{samples.leadTitle[lang]}</h3>
            <p>{samples.lead[lang]}</p>
          </div>
          <Link href={planHref(lang)} className={`${styles.btn} ${styles.btnLg}`}>
            {nav.cta[lang]}
          </Link>
        </div>

        <DayExample lang={lang} />
      </div>
      <SamplesMotion />
    </section>
  );
}

const STOP_ICONS = {
  tree: (
    <svg viewBox="0 0 24 24">
      <path d="M12 3 6.5 11h3L6 16h12l-3.5-5h3z" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
      <path d="M12 16v5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  ),
  sunset: (
    <svg viewBox="0 0 24 24">
      <path d="M4 17h16M7 17a5 5 0 0 1 10 0" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M12 6v2.4M6.3 8.6l1.6 1.6M17.7 8.6l-1.6 1.6M7 21h10" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  ),
};

/** 예시 칸 — 무료 초안의 하루. 장소 셋, 이동 시간, 첫 장소에 현지 팁 하나 */
function DayExample({ lang }: { lang: Lang }) {
  // 작은 사진은 장식이라 alt 를 비운다 (장소 이름이 바로 옆에 있다)
  const thumb = photo("example.seongsu", lang);
  return (
    <figure className={`${styles.t} ${styles.tApp}`}>
      <figcaption className={styles.appHead} data-w="text">
        <span>
          <span className={styles.chip}>{dayOne.sample[lang]}</span>
          <b>{dayOne.day[lang]}</b>
        </span>
      </figcaption>

      <div className={styles.ov} data-w="ov">
        {/* 테두리가 그려지는 모션용 선 — 모션이 꺼져 있으면 보이지 않고, 테두리는 box-shadow 가 그린다 */}
        <svg className={styles.ovLine} aria-hidden="true">
          <rect x="0.75" y="0.75" rx="19.25" pathLength={100} strokeDasharray="100 100" />
        </svg>
        <div className={styles.ovH}>
          <span className={styles.chip} data-w="text">{dayOne.date[lang]}</span>
          <span className={`${styles.chip} ${styles.chipAcc}`}>{dayOne.free[lang]}</span>
        </div>
        <p className={styles.ovt} data-w="text">{dayOne.theme[lang]}</p>
        <ol className={styles.rows}>
          {dayOne.stops.map((stop, i) => (
            <li key={stop.time} className={styles.row} data-w="row">
              {stop.icon === "photo" ? (
                <span className={styles.thumb}>
                  <Image src={thumb.src} alt="" fill sizes="52px" style={thumb.position ? { objectPosition: thumb.position } : undefined} />
                </span>
              ) : (
                <span className={styles.ic} aria-hidden="true">
                  {STOP_ICONS[stop.icon]}
                </span>
              )}
              <div>
                <span className={styles.tm}>
                  {stop.time}
                  {stop.travel && ` · ${stop.travel[lang]}`}
                </span>
                <p className={styles.pl}>{stop.place[lang]}</p>
                <p className={styles.nt}>{stop.note[lang]}</p>
                {i === 0 && (
                  <div className={styles.tip}>
                    <header>
                      <span>{tipLabel[lang]}</span>
                    </header>
                    <p>{dayOne.tip.highlight[lang]}</p>
                    <small>
                      <b>{draftCopy.avoid[lang]}:</b> {dayOne.tip.pitfall[lang]}
                    </small>
                    <small>
                      <b>{draftCopy.insider[lang]}:</b> {dayOne.tip.insider[lang]}
                    </small>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ol>
      </div>
    </figure>
  );
}
