# %% 1 | Word error rate, counted by edit distance (executed)
def wer(ref, hyp, unit=str.split):
    r, h = unit(ref), unit(hyp)
    d = [[(i + j, 0, i, j) if not i * j else None for j in range(len(h) + 1)] for i in range(len(r) + 1)]   # cost, S, D, I
    for i in range(1, len(r) + 1):
        for j in range(1, len(h) + 1):
            c, s, de, ins = d[i-1][j-1]; same = r[i-1] == h[j-1]
            c1, s1, d1, i1 = d[i-1][j]; c2, s2, d2, i2 = d[i][j-1]
            d[i][j] = min((c + (not same), s + (not same), de, ins), (c1 + 1, s1, d1 + 1, i1), (c2 + 1, s2, d2, i2 + 1), key=lambda t: t[0])
    cost, S, D, I = d[-1][-1]
    return cost / len(r), S, D, I
pairs = [("set the temperature to twenty two degrees", "set the temperature to twenty degrees"),
         ("set the temperature to twenty two degrees", "set the temperature to twenty two degree"),
         ("call mum on the way home", "call mom on the way home"),
         ("turn it off now", "turn it off now thank you"),
         ("yes", "yes i think so")]
print("  S  D  I     WER")
for ref, hyp in pairs:
    w, S, D, I = wer(ref, hyp); print(f"{S:3d}{D:3d}{I:3d}  {w:.4f}   {ref!r} heard as {hyp!r}")

# %% 2 | Four renderings of one sentence (executed)
ref = "the total is 25 dollars today"
for name, hyp in (("exact      ", ref), ("spelled out", "the total is twenty-five dollars today"),
                  ("with comma ", "the total is 25 dollars, today"), ("capitalised", "The total is 25 dollars today")):
    w, S, D, I = wer(ref, hyp); print(f"{name}: WER {w:.4f}  (S{S} D{D} I{I})")

# %% 3 | Character error rate on the first three pairs (executed)
for ref, hyp in pairs[:3]:
    print(f"WER {wer(ref, hyp)[0]:.4f}   CER {wer(ref, hyp, unit=list)[0]:.4f}   {hyp!r}")

# %% 4 | Real-time factor (executed; the timings are example inputs, not measurements)
for name, compute, audio in (("batch job        ", 3.0, 300.0), ("streaming target ", 0.25, 1.0), ("too slow         ", 1.4, 1.0)):
    rtf = compute / audio
    print(f"{name} {compute:.2f} s of compute for {audio:5.1f} s of audio -> RTF {rtf:.3f}  {'can stream' if rtf < 1 else 'cannot stream'}")
