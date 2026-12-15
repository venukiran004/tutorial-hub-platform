# %% 1 | How much audio is waiting after ten minutes (executed; a queue simulation with a 2 s stall every minute)
def backlog(rtf, minutes=10, stall=2.0):
    waiting = 0.0
    for second in range(minutes * 60):
        budget = 1.0 - (stall if second % 60 == 0 else 0.0)      # compute seconds available during this second
        waiting = max(0.0, waiting + 1.0 - budget / rtf)         # one second of audio arrives, budget/rtf is processed
    return waiting
for rtf in (0.3, 0.7, 1.0, 1.1):
    print(f"RTF {rtf}: {backlog(rtf):6.1f} s of audio waiting after 10 minutes")
