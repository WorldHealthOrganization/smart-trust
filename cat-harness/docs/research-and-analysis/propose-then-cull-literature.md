---
title: "Propose, then cull — the literature"
kind: research
summary: >-
  Is the harness probabilistic programming with deterministic culls? The sources behind the propose-then-cull methodology, each checked against its own page on 2026-12-04: what each supports, what it does not, and the corrections made to the reading list it started from.
---

# Propose, then cull — the literature
{: .no_toc }

1. TOC
{:toc}

---

> **What this page is.** The evidence behind the methodology
> [`propose-then-cull`](../../methodologies/propose-then-cull.md), the process
> [`propose-and-cull.bpmn`](../../processes/process/propose-and-cull.bpmn) and
> the requirement `req:propose-and-cull`. Every row was read from its own
> landing page, abstract or PDF on **2026-12-04**. "Read" names what was read.
> A licence is given only where the page showed one; "not shown" does not
> mean there is none.

## The claim, and the one source that carries it

The model says: an agent's output is a draw from a distribution, a gate
discards every draw that fails, so what survives is distributed as the
proposal *given that the gate passed*. That is rejection sampling with an
indicator likelihood, and it is exact conditioning.

| source | supports | does not support | read |
|---|---|---|---|
| Goodman, Mansinghka, Roy, Bonawitz, Tenenbaum, *Church: a language for generative models*, UAI 2008, PMLR R6:220–229; arXiv:1206.3255 | `query` samples "conditioned on the predicate procedure p returning True"; §4 defines it as "a simple rejection sampler from the conditional distribution"; and warns "exact sampling using this algorithm will often be intractable" | anything about language models | PDF and PMLR page |
| von Neumann, *Various techniques used in connection with random digits*, 1951, pp. 36–38; *Collected Works* vol. 5, 1961, pp. 768–770 | the origin of the rejection method: draw a pair, "reject the pair and call for a new pair" when it falls above the density | the series number: the scan says "Series 3", the usual citation says 12. Unresolved | LANL scan |
| Staton, Yang, Heunen, Kammar, Wood, *Semantics for probabilistic programming*, LICS 2016; arXiv:1601.04943 | a semantics of conditioning (soft constraints, `observe`/`factor`) with soundness and adequacy | rejection specifically | abstract |
| van de Meent, Paige, Yang, Wood, *An Introduction to Probabilistic Programming*, arXiv:1809.10756 | a general introduction; conditioning by likelihood weighting and importance sampling | **rejection sampling**: no such section was found in the part read. It was cited for that in the starting list; it is cited here only as the introduction | ToC and text to §3.1 |
| Saad, *Bayes Rule for Conditioning Probabilistic Programs*, arXiv:2610.10792 | conditioning on probability-zero events, where naive rejection never accepts | — | abstract |

**Derived, not quoted.** Proposing from `P` and accepting iff the draw is in
`A` accepts with probability `P(A)`, and the number of draws until one is
accepted is geometric with mean `1/P(A)`. No source read states this in these
words; the methodology labels it **Derived**.

## Language models as the proposal

| source | supports | read |
|---|---|---|
| Chen et al., *Evaluating Large Language Models Trained on Code* (Codex, HumanEval), arXiv:2107.03374 | "repeated sampling from the model is a surprisingly effective strategy"; 70.2 % solved with 100 samples, unit tests as the acceptance test | abstract |
| Li et al., *Competition-level code generation with AlphaCode*, Science 2022; arXiv:2203.07814 | "large-scale model sampling … followed by filtering based on program behavior". The clustering step is in the body, which was not read | abstract |
| Chen et al., *CodeT*, arXiv:2207.10397 | the model also writes the tests it is filtered by; pass@1 rises. A reason the harness keeps producer and checker apart | abstract |
| Jimenez et al., *SWE-bench*, ICLR 2024; arXiv:2310.06770 | accepted only if the patch applies and all tests pass: a fail-to-pass test plus a median of 51 regression tests — an acceptance gate plus a ratchet | abstract and §2 |
| Wang et al., *Self-Consistency*, ICLR 2023; arXiv:2203.11171 (CC BY 4.0) | sample many reasoning paths, keep the most consistent answer: a cull by agreement, not by a gate | abstract |
| Lew, Zhi-Xuan, Grand, Mansinghka, *SMC Steering of LLMs using Probabilistic Programs*, arXiv:2306.03081 | generation stated as posterior inference with SMC — the closest bridge between LLMs and PPL conditioning | abstract |
| Dohan et al., *Language Model Cascades*, arXiv:2207.10342 | compositions of LM calls "are probabilistic models" | abstract |
| Beurer-Kellner, Fischer, Vechev, *Prompting Is Programming* (LMQL), PLDI 2023; arXiv:2212.06094 | constraints applied during decoding | abstract |
| Poesia et al., *Synchromesh*, ICLR 2022; arXiv:2201.11227 (CC BY-NC-ND 4.0); Willard and Louf, arXiv:2307.09702; Geng et al., arXiv:2305.13971 | constrained decoding: the constraint moves *into* the proposal so fewer draws fail. Contrast with a cull after the fact | abstracts |

## Verifiers, and what an outcome gate misses

| source | supports | read |
|---|---|---|
| Cobbe et al., *Training Verifiers to Solve Math Word Problems*, arXiv:2110.14168 | a trained verifier picks the best of many candidates (best-of-n) | abstract |
| Ni et al., *LEVER*, ICML 2023; arXiv:2302.08468 (CC BY-NC-SA 4.0) | verifiers that read execution results | abstract |
| Lightman et al., *Let's Verify Step by Step*, arXiv:2305.20050 | process supervision beats outcome supervision | abstract |
| Uesato et al., arXiv:2211.14275 | outcome-only supervision reaches similar final-answer error but not correct reasoning: **a gate on the outcome can pass wrong steps** (statement 6 of the methodology) | abstract |
| Shinn et al., *Reflexion*, arXiv:2303.11366 (CC BY 4.0) | the agent revises from the gate's feedback — an adaptive retry, not a blind redraw (statement 5) | abstract |

## Repair loops: counterexample-guided synthesis

| source | supports | read |
|---|---|---|
| Solar-Lezama et al., *Combinatorial sketching for finite programs*, ASPLOS 2006, DOI 10.1145/1168857.1168907 | a "synthesize-verify loop": a verifier's counterexample is added to the synthesizer's inputs. The name CEGIS is not used here | PDF §5.4 |
| Alur et al., *Syntax-Guided Synthesis*, FMCAD 2013, DOI 10.1109/FMCAD.2013.6679385 (author copy CC BY-NC-SA 4.0) | names CEGIS, "perhaps the most popular approach"; the oracle returns a counterexample to the learner | PDF |

This is the right frame for *repair and re-propose*: the next proposal
depends on the last failure, so the independence the rejection argument needs
does not hold (methodology statement 5).

## Gates, ratchets and assurance outside software

| source | supports | read |
|---|---|---|
| NIST/SEMATECH e-Handbook §6.2.1 (acceptance sampling) and §6.3.2 (control charts) | a lot accepted or rejected on a sample; Shewhart control limits | pages |
| Shewhart, *Economic Control of Quality of Manufactured Product*, 1931 | the origin of statistical process control | AMS review only; book not opened |
| Dodge and Romig, *A Method of Sampling Inspection*, BSTJ 8(4), 1929, DOI 10.1002/j.1538-7305.1929.tb01240.x | the original acceptance-sampling paper | metadata only |
| Sardesai and Teton-Landis, Notion engineering blog, 2025; Mosher, Test Double, 2025 (practitioner sources) | ratchets: a tolerated baseline that may only shrink (statement 8) | pages |
| ACWG, *GSN Community Standard v3*, SCSC-141C, 2021; Bloomfield and Bishop, 2010, DOI 10.1007/978-1-84996-086-1_4 | structured assurance cases: an argument from evidence to a claim — what a QA report with its findings is a small instance of | citation pages |

## Corrections to the reading list this started from

The list the work began from had 18 entries. Checked one by one:

- **Wrong authors.** arXiv:1904.02079, *Symbolic Exact Inference for Discrete
  Probabilistic Programs*, is by Holtzen, Millstein and Van den Broeck, not
  Gehr, Misailovic and Vechev (who wrote PSI, a different paper).
- **Wrong title and framing.** arXiv:2306.02797 is *Human-like Few-Shot
  Learning via Bayesian Reasoning over Natural Language*, by Kevin Ellis alone;
  it is not "Bayesian Program Learning".
- **Overstated.** Mansinghka's 2009 dissertation presents Church; Church was
  introduced in Goodman et al., UAI 2008.
- **Author order.** *Probabilistic programs as a unifying language of
  thought* is Goodman, Gerstenberg, Tenenbaum (2024, in press).
- **Paraphrase, not quotation.** arXiv:2402.06025 does not say "softened
  deterministic likelihoods".
- **Off-topic.** arXiv:2604.07691 is a real paper about annotation in data
  visualisation; it is not about probabilistic programming and was dropped.
- **Wrong source for the main claim.** arXiv:1809.10756 was the suggested
  source for rejection sampling; Church is the source that supports it.

The other eleven resolved to the papers named. The full per-row table, with
venue, year and what was read, is kept with the work item that produced this
page.

## What this literature does not establish

- That the harness *is* a probabilistic program. The correspondence is exact
  only for a blind redraw against a fixed gate; everywhere else the
  methodology labels it a **Reading**.
- Any number for an LLM's proposal distribution, or any acceptance rate as a
  probability: proposals here are not independent.
- That a passing gate means a correct artefact. Uesato et al. is direct
  evidence of the gap.
