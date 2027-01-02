# Generates Assets/icon.png (original artwork: stylised bus under a red-gold temple roof).
from PIL import Image, ImageDraw
S=1024; im=Image.new('RGBA',(S,S),(0,0,0,0)); d=ImageDraw.Draw(im)
d.rounded_rectangle([40,40,S-40,S-40],radius=200,fill=(23,48,42,255))
d.polygon([(170,420),(512,190),(854,420),(780,420),(512,260),(244,420)],fill=(201,138,20,255))
d.polygon([(250,420),(512,262),(774,420)],fill=(185,50,42,255))
d.rectangle([200,470,824,770],fill=(243,239,228,255)); d.rounded_rectangle([200,470,824,560],radius=40,fill=(243,239,228,255))
for x in range(240,800,112): d.rounded_rectangle([x,510,x+92,610],radius=14,fill=(44,95,158,255))
d.rectangle([200,660,824,700],fill=(185,50,42,255))
for cx in (330,694): d.ellipse([cx-70,720,cx+70,860],fill=(30,30,30,255)); d.ellipse([cx-30,760,cx+30,820],fill=(170,170,170,255))
im.save('Assets/icon.png')
