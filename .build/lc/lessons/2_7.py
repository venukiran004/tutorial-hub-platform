from mk import *
p = Patch("2.7")
p.put("blocks/1/title", "Five chunks for five words")
p.put("blocks/1/caption", "Each word arrives as its own chunk, and joining the chunks gives the full string. A chat model itself ends its stream with one more **empty** chunk (1.2), which this parser does not pass on. **Never index the last chunk to find the final token**: add the chunks up and look at the sum.")
p.put("blocks/1/steps/1/state/0", "5")
p.put("blocks/3/text", "The model itself ends its stream with an empty chunk, as 1.2 found, and older versions passed it on through the parser. So do not rely on the number of chunks. Add them up.")
p.put("blocks/15/steps/0/state/0", "5")
p.put("blocks/16/rows/0/1", "5")
p.put("blocks/16/rows/0/2", "the parser forwards each chunk")
p.put("takeaways/1", "**`StrOutputParser` forwards chunks**: a five-word answer gave five chunks.")
p.put("takeaways/2", "**A chat model ends its stream with an empty chunk**; code that adds chunks up is fine, code that counts them is not.")
p.put("interview/questions/0/answer/3/text", "One detail worth knowing: a chat model closes its stream with an empty chunk. Code that accumulates is unaffected, code that counts chunks or looks at the last one is not.")
p.sub("adds one empty closer: 6.", "gives 5.")
p.code("Five words, five chunks", "Five words, five chunks (executed)", '''
from langchain_core.output_parsers import JsonOutputParser, StrOutputParser
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.runnables import RunnableGenerator, RunnableLambda
from fake import FakeChatModel
prompt = ChatPromptTemplate.from_template("{q}")
def chain(text): return prompt | FakeChatModel([text]) | StrOutputParser()
chunks = list(chain("one two three four five").stream({"q": "x"}))
print(chunks, len(chunks), repr("".join(chunks)))
''', "`StrOutputParser` forwards chunks rather than waiting for the whole message.")
p.code("A plain function at the end", "A plain function at the end (executed)", '''
print(list((chain("one two three") | RunnableLambda(lambda s: s.upper())).stream({"q": "x"})))
''', "One chunk. The lambda had to see the whole string before it could uppercase it.")
p.code("Partial objects, growing", "Partial objects, growing (executed)", '''
objects = prompt | FakeChatModel(['{"a": 1, "b": 2}']) | JsonOutputParser()
print(list(objects.stream({"q": "x"})))
''', "Each chunk is a more complete dict, not a fragment of text.")
p.prog("Partial objects, growing", "Progress with astream_events (executed)", '''
import asyncio
async def watch(c):
    async for e in c.astream_events({"q": "x"}, version="v2"):
        text = getattr(e["data"].get("chunk"), "content", "")
        if e["event"].endswith(("_start", "_end")) or text: print(f"{e['event']:21} {e['name'][:20]:20} {text!r}")
asyncio.run(watch(prompt | FakeChatModel(["one two"])))
''', "`stream` gives the answer. `astream_events` gives every step, with its name, and you choose which ones to show.")
p.sol("solution.py", '''
# two versions of the same clean-up step, and a test that finds the blocking one
def first_upper(s): return s[:1].upper() + s[1:]
def streaming(chunks):
    started = False
    for c in chunks:
        if not started: c = c.lstrip(); c, started = first_upper(c), bool(c)
        if c: yield c

text = "  one two three four"
versions = {"lambda at the end": chain(text) | RunnableLambda(lambda s: first_upper(s.strip())),
            "generator": chain(text) | RunnableGenerator(streaming)}
def streams(c): return len([x for x in c.stream({"q": "x"}) if x]) > 1
for name, c in versions.items(): print(f"{name:18} {list(c.stream({'q': 'x'}))} -> {'ok' if streams(c) else 'BLOCKS'}")
assert "".join(versions["generator"].stream({"q": "x"})) == versions["lambda at the end"].invoke({"q": "x"})
''', ["The lambda is correct and ends the stream. No error is shown anywhere.", "The generator changes only the first chunk that has text.", "`streams` is the test for CI: more than one chunk from the complete chain.", "The last line checks that both versions produce the same text."],
      body=["Clean the beginning of an answer, remove spaces and write the first letter in upper case, without stopping the stream. Write a test that fails if somebody adds a blocking step later."],
      requirements=["Both versions give the same text", "The generator version sends several chunks", "The test counts chunks of the whole chain"], hint="Only the first chunk with text needs a change. After that, pass everything on.")
p.save()
