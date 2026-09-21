'use client';

import { useId, useState } from 'react';
import { TRIAL_URL, WIEMAN_OS_OFFER, formatUsd } from '@/lib/product';
import styles from './ProductFitCheck.module.css';

const QUESTIONS = [
  {
    key: 'operator',
    title: 'Who needs to use the console?',
    options: [
      { value: 'solo', label: 'One operator in one business' },
      { value: 'team', label: 'A team with separate logins or permissions' },
    ],
  },
  {
    key: 'tools',
    title: 'Which tools do you need?',
    help: 'Core clients and tasks work without optional connections. Supported options include Google Gmail/Calendar, USD-only Stripe reporting, and Anthropic AI. Multi-currency reporting is not supported.',
    options: [
      { value: 'supported', label: 'Core features and/or these supported tools' },
      { value: 'unsupported', label: 'Outlook, non-USD reporting, or another required connection not listed' },
      { value: 'unsure', label: 'I need to check my tools first' },
    ],
  },
  {
    key: 'hosting',
    title: 'Are you comfortable owning the hosting?',
    help: 'Your Vercel and Supabase accounts; about $45/month combined on the planned paid tiers, before AI, usage, optional services, and taxes. You remain responsible for budgets, backups, and updates.',
    options: [
      { value: 'yes', label: 'Yes, I accept separate provider bills and account responsibilities' },
      { value: 'no', label: 'No, I need hosting and ongoing administration included' },
      { value: 'unsure', label: 'I need to understand the running costs first' },
    ],
  },
  {
    key: 'setup',
    title: 'How would you like to install it?',
    help: 'Standard setup uses a local installer and provider dashboards. Google can require manual OAuth configuration and provider approval; neither edition bypasses those requirements.',
    options: [
      { value: 'diy', label: 'I can run local setup tools and configure provider accounts' },
      { value: 'assisted', label: 'I want guided setup and walkthrough sessions' },
      { value: 'unsure', label: 'I am not sure I can do the technical setup alone' },
    ],
  },
] as const;

type Question = (typeof QUESTIONS)[number];
type AnswerKey = Question['key'];
export type ProductFitAnswers = Record<AnswerKey, string>;
type Fit = { kind: 'incomplete' | 'not-yet-fit' | 'self-serve' | 'assisted'; reasons: string[] };

const EMPTY_ANSWERS: ProductFitAnswers = { operator: '', tools: '', hosting: '', setup: '' };

export function getProductFit(answers: ProductFitAnswers): Fit {
  // Closed choices only: incomplete or unexpected values never become a sales recommendation.
  if (QUESTIONS.some(question => !question.options.some(option => option.value === answers[question.key]))) {
    return { kind: 'incomplete', reasons: [] };
  }
  const reasons: string[] = [];
  if (answers.operator === 'team') reasons.push('This edition has one operator, not shared team logins or permission roles.');
  if (answers.tools === 'unsupported') reasons.push('Outlook and unlisted required connections are not included. Stripe totals support USD-only data, not mixed or non-USD currencies. Assisted setup does not add custom integrations or currency conversion.');
  if (answers.tools === 'unsure') reasons.push('Confirm your required connections against the supported scope before choosing an edition.');
  if (answers.hosting === 'no') reasons.push('Both editions run in your accounts with separate bills. Neither includes ongoing hosting administration.');
  if (answers.hosting === 'unsure') reasons.push('Review provider costs and account responsibilities before making a purchase.');
  if (reasons.length) return { kind: 'not-yet-fit', reasons };
  return { kind: answers.setup === 'diy' ? 'self-serve' : 'assisted', reasons: [] };
}

export default function ProductFitCheck() {
  const id = useId();
  const [answers, setAnswers] = useState<ProductFitAnswers>(EMPTY_ANSWERS);
  const fit = getProductFit(answers);
  const tier = WIEMAN_OS_OFFER.tiers.find(edition => edition.id === fit.kind);

  return (
    <section id="fit-check" className={styles.check} aria-labelledby={`${id}-title`}>
      <p className={styles.eyebrow}>A fit check, not a sales quiz</p>
      <h2 id={`${id}-title`}>Is this the right setup for you?</h2>
      <p className={styles.intro}>Four choices to find a sensible next step. This check does not send or save your answers. No email, signup, or payment is required.</p>
      <div className={styles.questions}>
        {QUESTIONS.map((question, index) => (
          <fieldset className={styles.question} key={question.key} aria-describedby={'help' in question ? `${id}-${question.key}-help` : undefined}>
            <legend>{index + 1}. {question.title}</legend>
            {'help' in question && <p id={`${id}-${question.key}-help`} className={styles.help}>{question.help}</p>}
            <div className={styles.options}>
              {question.options.map(option => (
                <label className={styles.option} key={option.value}>
                  <input
                    type="radio"
                    name={`${id}-${question.key}`}
                    value={option.value}
                    checked={answers[question.key] === option.value}
                    onChange={() => setAnswers(current => ({ ...current, [question.key]: option.value }))}
                  />
                  <span>{option.label}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}
      </div>
      <div className={styles.result} role="status" aria-live="polite" aria-atomic="true">
        {fit.kind === 'incomplete' && <p>Answer all four questions to see a recommendation. Nothing is selected for you.</p>}
        {fit.kind === 'not-yet-fit' && <>
          <h3>This edition is not a fit yet.</h3>
          <ul>{fit.reasons.map(reason => <li key={reason}>{reason}</li>)}</ul>
          <p>Do not buy a setup service to solve a missing product capability. Review the scope below or ask a question before deciding.</p>
          <div className={styles.links}><a href="#supported-scope">Review the supported scope →</a><a href="mailto:caleb@wiemansystems.com">Ask about product fit →</a></div>
        </>}
        {tier && <>
          <h3>{tier.name} may fit your answers.</h3>
          <p>{fit.kind === 'self-serve'
            ? 'You want account ownership and are comfortable doing the technical setup. Self-serve includes the installation tools, guide, and 30 days of installation email support.'
            : 'You want account ownership with help getting started. Assisted setup includes the product, two 60-minute sessions, and help with up to three supported integrations; it is not ongoing administration or custom development.'}</p>
          <p><strong>{formatUsd(tier.amountCents)} total, one time.</strong> Provider costs are separate. This recommendation does not guarantee compatibility or change checkout availability.</p>
          <div className={styles.links}>
            <a href={`/wieman-os/buy?tier=${tier.id}`}>Review {tier.name} and terms →</a>
            <a href="/wieman-os#pricing">Compare both editions →</a>
          </div>
        </>}
      </div>
      <div className={styles.footer}>
        <button type="button" onClick={() => setAnswers(EMPTY_ANSWERS)}>Clear my choices</button>
        <a href={TRIAL_URL}>Explore the synthetic demo →</a>
      </div>
      <noscript><p>The interactive check needs JavaScript. Read the setup requirements and supported scope below; compare the editions only after those match your needs.</p></noscript>
    </section>
  );
}
