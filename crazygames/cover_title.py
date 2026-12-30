from PIL import Image,ImageDraw,ImageFont,ImageFilter
F='F:/Projects/promo_협곡방어전/v12_rampage/bhs.ttf'
def title(src,out,lines,size,cx,top,gap,tilt):
    im=Image.open(src).convert('RGBA'); L=Image.new('RGBA',im.size,(0,0,0,0)); y=top
    for t,k in lines:
        f=ImageFont.truetype(F,int(size*k)); m=Image.new('L',im.size,0); d=ImageDraw.Draw(m); w=d.textlength(t,font=f); p=(cx-w/2,y); d.text(p,t,font=f,fill=255)
        o=Image.new('L',im.size,0); ImageDraw.Draw(o).text(p,t,font=f,fill=255,stroke_width=max(4,int(size*.085)),stroke_fill=255)
        dp=int(size*.09); base=Image.new('L',im.size,0)
        for i in range(dp+1): base.paste(255,(0,i),o.crop((0,0,im.width,im.height-i)))
        L.paste((36,18,14,255),(0,0),base)
        b=d.textbbox(p,t,font=f); g=Image.new('RGBA',im.size,(0,0,0,0)); gd=ImageDraw.Draw(g)
        for yy in range(int(b[1]),int(b[3])+1):
            q=(yy-b[1])/(b[3]-b[1]); c=((255,247,205),(255,214,72)) if q<.5 else ((255,205,58),(247,142,30)); u=q*2%1 if q<1 else 1
            gd.line([(0,yy),(im.width,yy)],fill=tuple(int(c[0][j]+(c[1][j]-c[0][j])*u) for j in range(3))+(255,))
        L.paste(g,(0,0),m); y+=int(size*k*gap)
    L=L.rotate(tilt,resample=Image.BICUBIC,center=(cx,top+size)); sh=Image.new('RGBA',im.size,(0,0,0,0)); sh.putalpha(L.split()[3].filter(ImageFilter.GaussianBlur(size*.1)).point(lambda v:int(v*.45)))
    im.alpha_composite(sh); im.alpha_composite(L); im.convert('RGB').save(out)
title('c_land.png','cover_landscape_1920x1080.png',[('CANYON HOLD',1)],222,955,34,1,2)
title('c_port.png','cover_portrait_800x1200.png',[('CANYON',1),('HOLD',1.2)],164,400,30,.94,3)
title('c_sq.png','cover_square_800x800.png',[('CANYON',1),('HOLD',1.1)],150,400,14,.92,3)
a,b,c=[Image.open(f) for f in ('cover_landscape_1920x1080.png','cover_portrait_800x1200.png','cover_square_800x800.png')]
W=Image.new('RGB',(960+20+360+20+540,540),(20,20,24)); W.paste(a.resize((960,540)),(0,0)); W.paste(b.resize((360,540)),(980,0)); W.paste(c.resize((540,540)),(1360,0)); W.save('covers_preview.png'); print(a.size,b.size,c.size)
