import { BUSINESS, businessRows, ftcUrl } from "@/lib/business";
import { CONTACT_EMAIL, type Lang } from "../content";

const linkCls = "underline decoration-1 underline-offset-4";

/** 사업자 정보. 값은 lib/business.ts — 글자 크기와 색은 놓인 자리에서 물려받는다 */
export default function BusinessInfo({ lang, className = "" }: { lang: Lang; className?: string }) {
  const ftc = ftcUrl(BUSINESS);
  return (
    <div className={`flex flex-wrap gap-x-5 gap-y-1.5 ${className}`}>
      <dl className="contents">
        {businessRows(lang, CONTACT_EMAIL).map(({ label, value, href }) => (
          <div key={label} className="flex flex-wrap gap-x-1.5">
            <dt>{label}</dt>
            <dd className="font-medium">{href ? <a href={href} className={linkCls}>{value}</a> : value}</dd>
          </div>
        ))}
      </dl>
      {ftc && (
        <a href={ftc} target="_blank" rel="noopener noreferrer" className={linkCls}>
          {lang === "ko" ? "사업자정보 확인 (공정거래위원회)" : "Check this business (Korea Fair Trade Commission)"}
        </a>
      )}
    </div>
  );
}
