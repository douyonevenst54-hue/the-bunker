import type { Metadata } from "next";
import { cookies } from "next/headers";
import { asLang, LANG_COOKIE, STRINGS } from "@/lib/i18n";
import { CONTACT, OWNER } from "@/lib/legal";

export const metadata: Metadata = { title: "Privacy · THE BUNKER" };

// Privacy draft only. Confirm the publication date before release.
const PRIVACY_VERSION = { en: "December 23, 2026", ht: "23 desanm 2026" };

export default async function Privacy() {
  const lang = asLang((await cookies()).get(LANG_COOKIE)?.value);
  const ht = lang === "ht";
  const contact = <a href={`mailto:${CONTACT}`}>{CONTACT}</a>;
  return (
    <div className="card legal" lang={lang}>
      <div className="stage">THE BUNKER</div>
      <h1>{ht ? "Règleman sou konfidansyalite" : "Privacy Policy"}</h1>
      <p className="note">{ht ? "Vèsyon " : "Version "}{PRIVACY_VERSION[lang]}</p>

      {ht ? (
        <p>{OWNER} jere THE BUNKER, yon jwèt pou aprann prepare pou ijans. Règleman sa yo kouvri sit buildthebunker.com ak vèsyon jwèt la sou Pi. Nou pa vann enfòmasyon pèsonèl ou ni nou pa lwe yo bay lòt moun. Si w gen kesyon, ekri nou nan {contact}.</p>
      ) : (
        <p>{OWNER} operates THE BUNKER, an emergency preparedness game. This notice covers buildthebunker.com and the Pi editions of the game. We do not sell or rent your personal information. For questions, email {contact}.</p>
      )}

      <h2>{ht ? "Lè w ap jwe" : "Playing the game"}</h2>
      {ht ? (
        <>
          <p>Ou ka jwe kòm envite san w pa bay non w oswa imèl ou. Nou sèvi ak yon kòd jwè pou n anrejistre repons ou, tantativ ou, nòt ou ak pwogrè ou sou sèvè nou yo. Sa pèmèt nou ouvri lòt chanm ak nivo pou ou epi ba w badj. Nou ka asosye pwogrè ou te fè kòm envite sou aparèy sa a ak kont ou lè w kreye yon kont oswa lè w konekte.</p>
          <p>Nou sèvi ak ti fichye nan navigatè a pou n rekonèt sesyon ou epi sonje lang ou chwazi a pou jiska yon ane. Si w efase yo, ou ka pèdi aksè ak pwogrè ou kòm envite. Sa pa efase done ki sou sèvè nou yo.</p>
        </>
      ) : (
        <>
          <p>You can play as a guest without giving a name or email. We use a player ID to save answers, attempts, scores and progress on our servers so we can unlock rooms and levels and award badges. When you register or sign in, we may link guest progress on this device to your account.</p>
          <p>We use cookies to recognize your session and remember your language choice for up to one year. Clearing them can disconnect you from guest progress. It does not delete records on our servers.</p>
        </>
      )}

      <h2>{ht ? "Koneksyon ak peman sou Pi" : "Pi sign-in and payments"}</h2>
      {ht ? (
        <>
          <p>Lè w konekte sou Pi, jwèt la mande pèmisyon pou non itilizatè w ak peman yo. Nou verifye kòd aksè a avèk Pi Network oswa avèk sèvis koneksyon App Studio pou vèsyon sa a. Nou anrejistre non itilizatè w ak kòd Pi ba ou pou aplikasyon sa a ansanm ak pwogrè ou. Konekte pa fè w peye anyen.</p>
          <p>Lè w mande yon kado oswa yon rekonpans sou Testnet, jwèt la mande pèmisyon apa pou adrès bous ou. Nou verifye si pèmisyon an koresponn ak kont ou epi nou tcheke adrès piblik bous k ap resevwa peman an. Pou kado Nwèl la, nou kenbe yon anprent dijital adrès la pou menm bous la pa resevwa kado a de fwa. Test-π pa gen valè lajan. <strong>Nou pa janm mande fraz sekrè bous ou.</strong></p>
          <p>Pou sipò, Bunker Pass ak rekonpans yo, nou kenbe kòd jwè ak kòd Pi yo, kalite peman an, montan an, estati li, dat yo, kòd peman ak tranzaksyon ki disponib yo ak enfòmasyon sou erè. Sa pèmèt nou verifye peman, bay aksè epi regle pwoblèm. Tranzaksyon ki sou chèn blòk la piblik. Nou pa ka efase yo.</p>
          <p>Si w chwazi gade yon reklam Pi Network pou w jwenn yon rekonpans, nou verifye si w fin gade l. Nou anrejistre kòd reklam nan, kòd jwè w, dat la ak lè aksè a ap fini pou n bay rekonpans lan yon sèl fwa.</p>
        </>
      ) : (
        <>
          <p>Pi sign-in requests username and payment permissions. We verify an access token with Pi Network or, for the App Studio edition, its login service. We save your Pi username and the ID Pi assigns you for that app with your progress. Signing in does not charge you.</p>
          <p>When you claim a Testnet gift or reward, the game separately requests wallet address permission. We check that the permission belongs to your account and check the receiving wallet’s public address. For the Christmas gift, we keep a digital fingerprint of the address to prevent repeat claims by the same wallet. Test-π has no monetary value. <strong>We never ask for your wallet passphrase.</strong></p>
          <p>For support payments, Bunker Pass purchases and rewards, we keep player and Pi IDs, payment type, amount, status, dates, available payment and transaction IDs and error details. We use them to verify payments, grant access and resolve problems. Blockchain transactions are public and we cannot erase them.</p>
          <p>If you choose to watch a Pi Network ad for a reward, we check completion. We record the ad ID, player ID, date and access expiry so we can grant the reward once.</p>
        </>
      )}

      <h2>{ht ? "Kont ak abònman sou sit entènèt la" : "Accounts and memberships on the website"}</h2>
      {ht ? (
        <>
          <p>Sou sit la andeyò Pi, si w kreye yon kont ak imèl ou, nou kenbe adrès imèl ou, prenon w si w bay li, ak yon anprent dijital modpas ou. Nou pa kenbe modpas la jan w tape l la. Nou voye lyen pou chanje modpas atravè Resend. Chak lyen valab pou inèdtan epi w ka sèvi avè l yon sèl fwa.</p>
          <p>Si w pran yon abònman, Stripe jere peman ak kat la. Nou resevwa kòd kliyan Stripe ou, estati abònman an, konbyen fwa w peye ak dat peryòd la fini. Nou pa resevwa nimewo kat ou.</p>
        </>
      ) : (
        <>
          <p>Outside Pi, if you register by email, we keep your email, optional first name and a hash of your password. We do not store the password itself. We send one-time password reset links through Resend. Each link expires after one hour.</p>
          <p>If you subscribe, Stripe processes card payments. We receive your Stripe customer ID, subscription status, billing interval and period end date. We do not receive your card number.</p>
        </>
      )}

      <h2>{ht ? "Sa lòt moun ka wè" : "What other people can see"}</h2>
      {ht ? (
        <>
          <p>Lè w konfime ou vle pataje pwogrè ou, nou kreye yon paj piblik. Menm si w fèmen meni pataj la san w pa voye lyen an, paj la rete aktif. Nenpòt moun ki gen lyen an ka wè chanm, nivo ak badj ou yo. Si kont ou lye ak Pi, paj la pa montre non w. Pou lòt kont sou sit la, paj la ka montre premye pati non ki sou pwofil la. Li pa montre adrès imèl ou. Ansyen apèsi lyen an ka toujou montre non itilizatè Pi ou.</p>
          <p>Chwazi <strong>{STRINGS[lang].stopSharing}</strong> sou tablo pwogrè ou pou lyen an sispann mache. Sa pa efase kopi lòt moun te fè. Si w patisipe nan defi 72 èdtan an, klasman piblik la ka montre tinon w oswa yon non jwèt la ba ou, nòt ou ak non ekip ou.</p>
        </>
      ) : (
        <>
          <p>When you confirm sharing your progress, we create a public page. It stays active even if you dismiss the sharing menu without sending the link. Anyone with the link can see rooms, levels and badges. The page omits names for players linked to Pi. For other web players, it may show the first part of the display name. It does not display your email address. Older link previews may still show a Pi username.</p>
          <p>Choose <strong>{STRINGS[lang].stopSharing}</strong> on your dashboard to disable the link. This cannot remove copies others have made. If you play the 72-Hour Challenge, the public leaderboard may show your nickname or a game-generated name, score and crew name.</p>
        </>
      )}

      <h2>{ht ? "Estatistik ak sekirite" : "Usage statistics and security"}</h2>
      {ht ? (
        <>
          <p>Vercel Web Analytics konte vizit sou paj yo san li pa sèvi ak ti fichye nan navigatè a. Jwèt la ka sere kòd vizitè o aza nan memwa lokal navigatè a. Lè fonksyon sa yo aktive, nou anrejistre kalite aparèy la, etap nan jwèt la, fason w jwe ak etap koneksyon ak demann kado yo. Kèk done sou jwèt la ka gen kòd jwè w tou. Nou sèvi ak estatistik sou tout jwè yo pou amelyore leson yo epi ak rapò teknik pou konprann pwoblèm koneksyon ak peman.</p>
          <p>Nou sèvi ak HTTPS ak sesyon ki gen siyati dijital. Lè yon moun eseye konekte ak modpas san siksè, nou anrejistre imèl ak adrès IP pou limite tantativ yo sou yon peryòd 15 minit. Detanzantan nou efase dosye tantativ ki gen plis pase 24 èdtan yo.</p>
        </>
      ) : (
        <>
          <p>Vercel Web Analytics counts page visits without cookies. The game can save random visitor IDs in browser local storage. Where enabled, we record device type, gameplay steps, play mode and sign-in and gift claim milestones. Gameplay events may also include your player ID. We use aggregate results to improve lessons and technical logs to troubleshoot sign-in and payments.</p>
          <p>We use HTTPS and signed sessions. We record email and IP addresses for failed password sign-ins to limit attempts over a 15-minute window. We periodically clear failure records older than 24 hours.</p>
        </>
      )}

      <h2>{ht ? "Sèvis nou itilize" : "Services we use"}</h2>
      {ht ? (
        <p>Vercel ebèje jwèt la epi bay estatistik. Neon jere bazdone a. Navigatè w mande polis ekriti yo nan Google Fonts. Selon vèsyon an ak chwa w fè, Pi Network ak App Studio ede ak koneksyon, Pi Network jere peman ak reklam sou Pi, Stripe jere peman ak kat epi Resend voye imèl.</p>
      ) : (
        <p>Vercel hosts the game and provides analytics. Neon hosts our database. Your browser requests fonts from Google Fonts. Depending on the edition and your choices, Pi Network and App Studio help with sign-in, Pi Network handles Pi payments and ads, Stripe processes card payments and Resend sends email.</p>
      )}

      <h2>{ht ? "Timoun" : "Children"}</h2>
      {ht ? (
        <p>Kont yo se pou moun ki gen 13 an oswa plis. Timoun ki poko gen 13 an ka jwe kòm envite oswa ak yon paran oswa yon responsab legal sou kont granmoun nan. Si w kwè yon timoun ki poko gen 13 an ban nou enfòmasyon pèsonèl, ekri nou pou n efase yo.</p>
      ) : (
        <p>Accounts are for people aged 13 or older. Children under 13 can play as guests or with a parent or guardian using the adult’s account. If you believe a child under 13 gave us personal information, contact us so we can delete it.</p>
      )}

      <h2>{ht ? "Konsèvasyon, efasman ak chanjman" : "Retention, deletion and changes"}</h2>
      {ht ? (
        <>
          <p>Nou kenbe done kont ou toutotan kont lan aktif. Kèk dosye peman oswa rekonpans ka rete nan sistèm nan apre kont lan efase. Pou w mande yon kopi done ou oswa pou n efase kont ou, ekri nou nan {contact}.</p>
          <p>Si nou fè yon chanjman enpòtan nan règleman sa yo, n ap mete dat la ajou epi avèti jwè ki konekte yo sou sit la.</p>
        </>
      ) : (
        <>
          <p>We keep account data while your account is active. Some payment and reward records may remain after account deletion. To request a copy of your data or deletion of your account, email {contact}.</p>
          <p>If this notice changes in an important way, we will update the version date and notify signed-in players on the site.</p>
        </>
      )}
    </div>
  );
}
