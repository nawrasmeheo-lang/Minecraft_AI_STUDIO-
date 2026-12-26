import struct, pathlib
n=32
header=struct.pack("<IiiHHIIiiII",40,n,n*2,1,32,0,n*n*4,0,0,0,0)
pixels=bytearray()
for y in range(n):
 for x in range(n):
  dark=x<4 or y<4 or x>=28 or y>=28 or (12<x<19 and y>10)
  pixels.extend((35,65,28,255) if dark else (65,180,90,255))
mask=bytes(((n+31)//32)*4*n)
data=header+pixels+mask
ico=struct.pack("<HHH",0,1,1)+struct.pack("<BBBBHHII",n,n,0,0,1,32,len(data),22)+data
p=pathlib.Path("src-tauri/icons/icon.ico")
p.parent.mkdir(parents=True,exist_ok=True)
p.write_bytes(ico)
assert p.read_bytes()==ico
