"""write lib/static_files/data.blood: the files of static/ as byte constants (go:embed in the original)"""
import pathlib
import sys

root = pathlib.Path(sys.argv[1])


def literal(data: bytes) -> str:
    special = {0x22: '\\"', 0x5C: "\\\\"}
    return "".join(special.get(b) or (chr(b) if 32 <= b < 127 else f"\\x{b:02x}") for b in data)


files = [f for d in ("assets", "external", "instance") for f in sorted((root / d).iterdir()) if f.name != ".gitkeep"]

print("namespace static_files\n\n// written by build.sh\n")
for i, f in enumerate(files):
    data = f.read_bytes()
    print(f'// {f.relative_to(root)}\nconst F{i}: [u8; {len(data)}] = b"{literal(data)}"\n')
print("fn embedded(name: str) -> Option<Vec<u8>> {\n    match name {")
for i, f in enumerate(files):
    print(f'        "{f.relative_to(root)}" => .Some(F{i}.to_vec()),')
print("        _ => .None,\n    }\n}")
