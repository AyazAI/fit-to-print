# Fit to Print

**A font fitted to how you read.**

![A pretend reader answers true or false questions while the letters change shape, then gets a font called Robo Sans](demo.gif)

You answer silly true or false questions, like "Grass is purple and tastes of coins". A small AI times each answer, changes the shape of the letters, and tries again. At the end it cuts you a real font file with your name on it, then races it against the plain font without telling you which is which.

**[Get fitted](https://ayazai.github.io/fit-to-print/)**. About three minutes. Nothing to install, no account, no API key. Your answers never leave the page.

The race often says "Too close to call". That's not a bug. Read on.

## Does it make you read faster?

Probably not by much, and three minutes can't prove it. Reading times jump around a lot from one sentence to the next, much more than letters change them.

I haven't tested this on real people yet. I did test it on 600 made-up readers, each with a hidden favourite shape and realistic-looking noise (my guess: about 27% from one sentence to the next, plus the odd lost thought):

| How much shape matters to the reader | Average gain from the fitted font | Best gain possible | Font really was faster | Race after 10 pairs: won / too close / lost |
|---|---|---|---|---|
| Not at all | 0.0% | 0.0% | n/a | 1% / 99% / 0% |
| A little | 0.0% | 2.3% | 48% | 1% / 99% / 0% |
| Some | 0.7% | 5.9% | 59% | 2% / 98% / 0% |
| A lot | 3.1% | 11.3% | 68% | 3% / 97% / 0% |

So it finds part of the way there if letter shape matters a lot to you, and is a coin toss if it doesn't. More than twice as many answers helped only a little. You can run this yourself with `node test/simulate.js 150 0.27`.

This is a toy. It isn't an eye test and it makes no claims about any reading condition.

## How it works

**The letters.** The base is [Roboto Flex](https://github.com/googlefonts/roboto-flex), a variable font. The page changes four things: weight, width, x-height (how tall the small letters are) and spacing. Every shape is scaled to fill the same area, so a shape can't win just by being bigger.

**The timing.** You pick a small text size, because shape matters more there. Wrong answers, very fast ones and very slow ones don't count. The true or false trick means you have to read the sentence, not just press a key.

**The learning.** A Gaussian process, the same family of method AdaptiFont uses, estimates how long each shape would take you. It allows for sentence length, for getting quicker with practice, and for "false" taking longer than "true". It picks the next shape by looking for one that could turn out fastest. It starts from a hunch that extreme letters are slower, so with weak evidence your font stays close to plain.

**The race.** Your font and the plain one read the same number of sentences, in pairs, in random order. It only says "won" or "lost" when luck is an unlikely explanation. You can add pairs up to 30, and the bar is set higher to allow for looking three times.

**The font file.** `src/sfnt.js` cuts a normal TrueType font out of the variable one, in the browser. Checked against fontTools at seven shapes, the outlines match to within 1.5 units and the widths match exactly (2048 units is the size of the letter).

**Watch a pretend reader** runs the same page with a made-up reader who likes wide, heavy letters. The demo above is that reader.

## Run it yourself

Download the folder and open `index.html`. To change something, edit `src/` and run `node build.js`.

| File | What it does |
|---|---|
| `src/fit.js` | the learning and the race |
| `src/sfnt.js` | reads the variable font, writes yours |
| `src/sentences.js` | 136 sentences |
| `src/page.js`, `style.css`, `index.src.html` | the page |
| `font/base.ttf` | the cut-down Roboto Flex, made by `tools/make_font.py` |
| `test/simulate.js` | the made-up readers |
| `test/check_font.py` | compares font files with fontTools |

Tested in Chrome on a computer and at phone size. Not yet on a real phone, Firefox or Safari.

## Related work

The idea comes from research, not from me. [AdaptiFont](https://arxiv.org/abs/2104.10741) (Kadner, Keller and Rothkopf, 2021) tuned generated fonts to 11 readers with Bayesian optimisation, using 95 texts of about 100 words each, which is far more reading than this page asks for. The authors said they applied for a patent. [Their fonts and code](https://github.com/RothkopfLab/AdaptiFont) are public. The [Virtual Readability Lab](https://readabilitylab.xyz/) tests which of several fonts you read fastest. The true or false sentences follow an idea in [Crossland and colleagues, 2008](https://pmc.ncbi.nlm.nih.gov/articles/PMC2294132/).

What's different here: it runs in a web page, it takes minutes, you get an installable font, and it races the result against plain in front of you.

## Licence

Code: MIT. The base font and every font you make: [SIL Open Font License](font/OFL.txt). Roboto Flex is copyright 2017 The Roboto Flex Project Authors; the version here is modified.
