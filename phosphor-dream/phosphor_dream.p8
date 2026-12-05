pico-8 cartridge // http://www.pico-8.com
version 41
__lua__
-- phosphor: dream
-- open water. something circles the boat.
-- arrows: paddle / lean away
-- z: hold+release to cast, hook, yank
-- x: sonar, hold to reel
-- catch your quota before the clock runs out

rb=split"8,9,10,11,12,14"
-- per fish kind: 1 green 2 blue 3 pink 4 yellow 5 purple (electric)
chc=split"11,12,14,10,2"
rates=split"0.13,0.068,0.062,0.12,0.1"
spins=split"1.6,1.05,1.2,1.4,2.4"
pts=split"50,250,300,150,350"
-- waves: which fish swim : which ones you must catch
waves=split("1:11;14:4;14:44;124:2;124:24;1234:3;12345:5;12345:345;12345:2345",";",false)
hints=split(";;;blue teleports. tap z just|after it reappears.;;pink splits in two|at half strength.;purple can charge a shock.|line crackling? let go.",";")
pc=split"11,12,8,14,9,10"
dt=1/30
-- walkthrough steps (waves 1-2, first time): the game pauses on each until z or x
tuts=split("fish hide in the dark.|press x to ping sonar.;paddle toward a marker.|hold z to aim, release to cast.;a bite!|press z to hook it.;lean away from the fish|and hold x to reel.;the line is too tight!|let go of x to ease it.;catch the colors shown top left|before the timer runs out.;yellow thrashes in a rhythm.|watch for the ! above it.;the ! means a thrash is coming.|let go of x.;it's thrashing!|press z now to yank.",";")

function rbow(i) return rb[flr(i)%6+1] end
function dist(dx,dy) local a,b=dx/32,dy/32 return sqrt(a*a+b*b)*32 end
-- distance and heading from b to a
function dd(a,b) local x,y=a.x-b.x,a.y-b.y return dist(x,y),atan2(x,y) end
function bl(n) return flr(tt*n)%2==0 end
-- world to screen, lifted by z
function I(x,y,z) return x-y-camx,(x+y)/2-camy-(z or 0) end
function P(c,x,y,z) color(c) pset(I(x,y,z)) end
-- a point on a flat ring around x,y on the screen
function E(x,y,a,r,c) pset(x+cos(a)*r,y+sin(a)*r/2,c) end
-- r along heading a from x,y
function pol(x,y,a,r) return x+cos(a)*r,y+sin(a)*r end
function far(x,y) return max(abs(x-64),abs(y-64)) end
function lerp(a,b,t) return a+(b-a)*t end
function wrapa(a) return (a+0.5)%1-0.5 end
-- "k=v,k=v" into table t
function T(s,t) for p in all(split(s)) do local a,b=unpack(split(p,"=")) t[a]=b end return t end
function stick()
 local b=btn()
 local sx,sy=(b>>1&1)-(b&1),(b>>3&1)-(b>>2&1)
 local ax,ay=sy+sx/2,sy-sx/2
 local l=dist(ax,ay)
 if l>0 then ax/=l ay/=l end
 return ax,ay,l
end
function S(z,wx,wy) return kx0+wx-wy,ky0+(wx+wy)/2-z end

function _init()
 -- kayak hull: 32 headings drawn into the sprite sheet once
 for q=0,31 do
  local ca,sa,ox,oy=cos(q/32),sin(q/32),q%5*24,flr(q/5)*16
  for v=-7,7 do
   for u=-11,11 do
    local wx,wy=v+u/2,v-u/2
    local lx,ly=abs(wx*ca+wy*sa),abs(wy*ca-wx*sa)
    local t=lx/7
    if ly<=1.25*(1-t*t)+0.4 then
     sset(ox+12+u,oy+8+v,lx<0.9 and ly<0.6 and 5 or 6)
    end
   end
  end
 end
 -- tables that stand in as _ENV still see the globals
 mt,G={__index=_ENV},_ENV
 k=setmetatable(T("x=0,y=0,vx=0,vy=0,a=0.1,stroke=0,st=0",{ez={9,9}}),mt)
 fish,stars,parts,rings,echoes,ripples,pups={},{},{},{},{},{},{}
 cartdata"phosphor_dream_3" best=dget(0) hz=dget(1)
 menuitem(1,"replay hints",function() hz=0 dset(1,0) end)
 tst=dget(2)>0 testmenu()
 -- item timers 2-5, sonar cooldown 6, stun 7, shock flash 8
 it=split"0,0,0,0,0,0,0,0"
 rod=setmetatable(T("s=idle,tm=0,yt=0,x=0,y=0,ra=0,up=0",{}),mt)
 T("lvl=1,gh=0,hn=0,busy=0,score=0,ot=0,shake=0,hs=0,bant=0,tt=0,state=title",_ENV)
 maintain()
 music(4,0,7)
end

-- test mode: every fish swims in every wave
function testmenu()
 menuitem(2,"test mode: "..(tst and "on" or "off"),function()
  tst=not tst dset(2,tst and 1 or 0) testmenu()
  if tst then ws,need="12345","12345" end
  return true
 end)
end

function start_level()
 ws,need=unpack(split(waves[min(lvl,9)],":",false))
 hint,hn,tut,seen,ct=hints[lvl] or "",lvl>hz and 6 or 0,lvl<3 and lvl>hz,{}
 hz=max(hz,lvl) dset(1,hz)
 if lvl>9 then
  need=""
  for i=1,min(lvl-6,7) do need=need..rnd(split"2,3,4,5") end
 end
 if tst then ws,need="12345","12345" end
 T("timer=75,state=play,bant=2.5",_ENV) ban=tst and "test mode" or "wave "..lvl
 fish,pups,echoes={},{},{} rod.s,rod.f,f2="idle"
 for i=1,5+min(lvl,4) do add(fish,newfish(setmetatable({},mt))) end
 coach(1)
end

-- freeze on a walkthrough step: steps 1-6 belong to wave 1, 7-9 to wave 2
function coach(n)
 if tut and not seen[n] and (n<7)==(lvl<2) then seen[n]=1 ct=split(tuts[n],"|") ctm=0.6 end
end

function newfish(f)
 local _ENV=f
 for i=1,12 do
  x,y=pol(k.x,k.y,rnd(),35+rnd(75))
  local ok=1
  for g in all(fish) do if g~=f and dd(g,f)<36 then ok=nil end end
  if ok then break end
 end
 tx,ty=x,y
 -- lean toward what the wave still needs
 kind=rnd(split(#need>0 and rnd()<0.5 and need or ws,1))
 -- always one green about (it's the only way to win back time),
 -- and from wave 6 only that one
 local g
 for o in all(fish) do if o~=f and o.s~="gone" and o.kind==1 then g=1 end end
 if not g then kind=1 elseif kind==1 and lvl>5 then kind=rnd(split(sub(ws,2),1)) end
 s,seen,seed,d="wander",0,rnd(6)
 return f
end

function maintain()
 for f in all(fish) do
  if f.s=="wander" and dd(f,k)>170 then newfish(f) end
 end
 for s in all(stars) do
  if max(abs(s.x-k.x),abs(s.y-k.y))>110 then del(stars,s) end
 end
 while #stars<46 do
  add(stars,{x=k.x+rnd(200)-100,y=k.y+rnd(200)-100,ph=rnd(),sp=0.3+rnd()})
 end
 -- keep numbers small: slide the whole world back around the boat
 if max(abs(k.x),abs(k.y))>900 then
  local sx,sy=k.x,k.y
  local function mv(o) o.x-=sx o.y-=sy end
  for l in all{fish,stars,parts,rings,echoes,ripples,pups,{k,rod,sonar}} do foreach(l,mv) end
  for f in all(fish) do f.tx-=sx f.ty-=sy end
 end
end

function ripple(m,x,y) if #ripples<24 then add(ripples,{x=x,y=y,r=1,m=m}) end end
function wake(r,m) ripple(m,pol(k.x,k.y,k.a,-r)) end
function part(x,y,z,vx,vy,vz,life,c,red) add(parts,setmetatable({x=x,y=y,z=z,vx=vx,vy=vy,vz=vz,life=life,c=c,red=red},mt)) end

function burst(o,big)
 local x,y=o.x,o.y
 add(rings,setmetatable({x=x,y=y,age=0,big=big},mt))
 local n,v=big and 20 or 10,big and 30 or 18
 for i=1,n do
  local a,s=i/n+rnd(0.04),v*(0.55+rnd(0.6))
  part(x,y,2,cos(a)*s,sin(a)*s,v*(0.4+rnd()),big and 1 or 0.7,i)
 end
end

function spark(x,y,n,red)
 for i=1,n do part(x,y,3,rnd(40)-20,rnd(40)-20,10+rnd(20),0.6,i,red) end
end

-->8
-- update

function _update()
 if hs>0 then hs-=1 return end
 tt=(tt+dt)%960
 zp=btn(4) and not zh xp=btn(5) and not xh zh=btn(4) xh=btn(5)
 busy=max(busy-dt) bant=max(bant-dt) hn=max(hn-dt)
 -- a walkthrough step holds everything until its button
 if ct then
  ctm-=dt
  if ctm<=0 and (zp or xp) then ct=nil end
  return
 end
 if state~="play" then
  ot-=dt
  if ot<=0 then
   if state=="clear" then lvl+=1 start_level()
   elseif zp then T("lvl=1,score=0,cmb=0,gh=0",_ENV) sfx(15) start_level() end
  end
  return
 end
 timer-=dt
 if timer<10 and flr(timer)<flr(timer+dt) then sfx(18) end
 if timer<=0 and rod.s~="hooked" then
  T("state=over,ot=1.5,timer=0",_ENV) sfx(19) music(4,500,7)
  best=max(best,score) dset(0,best)
  return
 end
 -- power-ups drift on the water
 local s=it[7]
 if zp or xp then it[7]-=0.1 end
 for i=2,8 do it[i]=max(it[i]-dt) end
 if s>0 and it[7]<=0 and rod.s=="hooked" and not tut then music(0,0,7) end
 for p in all(pups) do
  p.life-=dt
  if dd(p,k)<9 then
   del(pups,p) burst(p) fx(17,1) bant=1.5
   ban=split"+20 sec,steel line,power reel,lure,glow,golden hook"[p.pk]
   if p.pk==1 then timer+=20 elseif p.pk==6 then gh=2 else it[p.pk]=15 end
  elseif p.life<=0 then del(pups,p) end
 end
 do
  local _ENV=k
  -- rod in hand: he can only lean and brace
  local ax,ay,l=stick()
  pad=l>0 and rod.s=="idle"
  local p=pad and 50 or 22
  vx+=ax*p*dt vy+=ay*p*dt
  if pad then
   stroke+=0.03 st+=dt
   if st>0.55 then st=0 sfx(12) end
  end
  vx*=0.963 vy*=0.963
  local sp=dist(vx,vy)
  if sp>32 then vx*=32/sp vy*=32/sp end
  x+=vx*dt y+=vy*dt
  -- heading: toward a hooked thing while it tows you, else the way you're going
  if rod.s=="hooked" then
   local _,h=dd(rod.f,k)
   a+=wrapa(h-a)*0.1
  elseif sp>2 then
   a+=wrapa(atan2(vx,vy)-a)/6
  end
  a%=1
  if sp>9 and rnd(6)<1 then wake(7,6) end
 end

 -- sonar
 if xp and it[6]<=0 and rod.s~="hooked" then sonar={x=k.x,y=k.y,r=0} it[6]=1.6 sfx(0) end
 if sonar then
  sonar.r+=3.333
  for f in all(fish) do
   local _ENV=f
   if s~="gone" and sh~=sonar and dd(f,sonar)<=sonar.r then
    sh,seen=sonar,0.7
    del(echoes,e) e=add(echoes,{x=x,y=y,life=4.5,seed=rnd(6),c=chc[kind]})
    sfx(1)
   end
  end
  if sonar.r>115 then sonar=nil coach(2) end
 end

 foreach(fish,upd_fish)
 upd_rod()

 for e in all(echoes) do e.life-=dt if e.life<=0 then del(echoes,e) end end
 for r in all(ripples) do r.r+=0.2333 if r.r>r.m then del(ripples,r) end end
 for r in all(rings) do r.age+=dt if r.age>(r.big and 1.4 or 0.9) then del(rings,r) end end
 for p in all(parts) do
  local _ENV=p
  life-=dt
  if life<=0 then del(parts,p)
  else
   x+=vx*dt y+=vy*dt z+=vz*dt vz-=3.667
   vx*=0.97 vy*=0.97
   if z<0 then z=0 vz*=-0.3 end
  end
 end
 shake=max(shake-dt)
 maintain()
 -- the wave only ends once nothing is left on the line
 if #need==0 and rod.s~="hooked" then
  score+=flr(timer)*10>>16
  T("state=clear,ot=3,ban=wave clear,bant=3",_ENV)
 end
end

function upd_fish(f)
 local _ENV=f
 seen=max(seen-dt,it[5]>0 and 0.5 or 0)
 if s=="gone" then
  rs-=dt if rs<=0 then newfish(f) end
 elseif s=="wander" then
  if seek(f,tx,ty,5,2)<2 then
   tx,ty=pol(x,y,rnd(),8+rnd(20))
  end
 elseif s=="approach" then
  seek(f,rod.x,rod.y,it[4]>0 and 40 or 7,1)
 elseif s=="flee" then
  x+=vx*dt y+=vy*dt ft-=dt
  if ft<=0 then s="wander" tx,ty=x,y end
 else
  orbit(f)
 end
end

-- swim toward x,y at speed s unless within m
function seek(f,x,y,s,m)
 local dx,dy=x-f.x,y-f.y
 local d=dist(dx,dy)
 if d>=m then s=min(d,s*dt) f.x+=dx/d*s f.y+=dy/d*s end
 return d
end

function flee(f)
 local _,a=dd(f,k)
 T("s=flee,ft=1.2",f) f.vx,f.vy=pol(0,0,a+rnd(0.2)-0.1,35)
end

function upd_rod()
 local _ENV=rod
 tm+=dt yt=max(yt-dt)
 if s~="idle" then
  up=min(1,up+0.15)
  local _,h=dd(rod,k)
  ra+=wrapa(h-ra)*0.25
 else up=0 end
 if s=="idle" then
  if zp then ch=0 end
  if ch and btn(4) then ch=min(1,ch+0.0367)
  elseif ch then
   local r=12+ch*30 ch=nil
   tm,s=0,"cast" sfx(2)
   x,y=pol(k.x,k.y,k.a,r)
  end
 elseif s=="cast" then
  if tm>=0.5 then
   ripple(9,x,y)
   -- the nearest fish comes to it
   local bd,r=99,it[4]>0 and 80 or 36
   f=nil
   for g in all(fish) do
    local u,v=g.x-x,g.y-y
    local d=dist(u-v,(u+v)/2)
    local m=d-(g.e and g.e.life>0 and 30 or 0)
    if g.s=="wander" and d<r and m<bd then f,bd=g,m end
   end
   if f then
    s,tm,nib,f.s="wait",0,-1,"approach"
    bite=it[4]>0 and 0.2 or 1+rnd(3.5) nibs={}
    for i=1,flr(rnd(3.2)) do add(nibs,0.6+rnd(bite-0.6)) end
   else s,tm="empty",0 end
  end
 elseif s=="empty" then
  if tm>1.2 then s="idle" sfx(14) end
 elseif s=="wait" then
  if zp or dd(rod,k)>60 then flee(f) s="idle" sfx(14)
  else
   for n in all(nibs) do
    if tm>=n then del(nibs,n) nib=tm sfx(3) ripple(4,x,y) end
   end
   if tm>=bite and dd(f,rod)<4 then
    s,tm="bite",0 sfx(4) ripple(12,x,y) ripple(7,x,y) coach(3)
   end
  end
 elseif s=="bite" then
  if zp then hook(f)
  elseif tm>(tut and 2 or 0.6) then flee(f) s="idle" sfx(14) end
 elseif s=="hooked" then
  fight(f)
  foreach({f2},fight)
 end
end

function hook(f,two)
 rod.s="hooked" sonar=nil f.s="hooked"
 local r,a=dd(f,k)
 f.d=setmetatable(T("hp=1,ten=0,surge=0,warn=0,segs=12,rt=30,chg=1.2,yf=0,yb=0,ft=0,al=0,yw=0,tb=2.5,trl=0",{st=(f.kind>3 and 1.4 or 2.6)+rnd(1.5),a=a,r=r,v=rnd{-1,1}*0.13}),mt)
 burst(f)
 if not two then
  coach(f.kind==4 and 7 or 4)
  T("ban=hooked!,bant=1.2,shake=0.3",_ENV) fx(5,1) if not tut then music(0,0,7) end
 end
end

-- it circles you, changing its mind
function orbit(f)
 local _ENV,b=f.d,f.kind
 chg-=dt
 if chg<=0 then
  chg=0.9+rnd(1.6)
  v=rnd{-1,1}*(0.09+rnd(0.14))*spins[b]
  rt=20+rnd(22)
 end
 -- blue blinks to the other side of the boat
 if b==2 then
  tb-=dt
  if not bw then
   if surge+warn>0 then tb=max(tb,1.6) end
   -- a short tell first, then the blink, then the window
   if tb<0.4 then bw=1 warn=0.4 st=max(st,3) fx(7,1) end
  end
  if tb<=0 then
   tb=2.8+rnd(2) spark(f.x,f.y,6) a+=0.5 bw=nil
   f.x,f.y=pol(k.x,k.y,a,r) fx(39,1) spark(f.x,f.y,6) yw=0.4 yk=nil
  end
 end
 -- pink spirals in and out, faster as it weakens
 if b==3 then rt=24+sin(tt*0.6)*14 end
 if trl>0 then trl-=dt part(f.x+rnd(4)-2,f.y+rnd(4)-2,3,0,0,8,0.35,1,2) end
 a+=v*(surge>0 and 2.3 or 1)*(b==3 and 1.8-hp or 1)*dt
 r+=(rt-r)/15
 local tx,ty=pol(k.x,k.y,a,r)
 f.x+=(tx-f.x)*0.2 f.y+=(ty-f.y)*0.2
 if f==rod.f then rod.x,rod.y=f.x,f.y end
end

-- lean away and hold z together to drain it
-- (runs inside the fish's fight data, so globals are written through G)
function fight(f)
 local _ENV,e,yel,b=f.d,mid(0,lvl-2,7),f.kind>3,f.kind
 -- a shock that lands while you hold x or press z stuns you
 if zap and surge>0 and it[7]<=0 and (btn(5) or zp) then
  it[7]=5 G.shake=0.6 fx(41,1) spark(k.x,k.y,16,true) G.ban,G.bant="stunned!",1.2
  if not tut then music(4,0,7) end
 end
 local stn=it[7]>0
 local ax,ay=stick()
 if stn then ax,ay=0,0 end
 local dx,dy=k.x-f.x,k.y-f.y
 local dl=max(dist(dx,dy),0.01)
 local awx,awy=dx/dl,dy/dl
 local pull=ax*awx+ay*awy
 local reel=btn(5) and not stn
 local good=pull>0.35
 local reeling=good and reel
 if f==rod.f then G.rl=reeling end
 -- warning, then the surge
 st-=dt
 if b>1 and surge<=0 then
  if st<=0 then
   surge=zap and 0.5 or yel and 0.8 or 0.85+rnd(0.5)
   st=surge+(yel and max(0.9,(b==5 and 2.1 or 1.2)+(rnd(2)-1)*e*0.07) or 2+rnd(2.4)) warn=0 yk=nil yw=(b==2 or zap) and 0 or 0.5
   fx(zap and 41 or 8,1) G.shake=0.4
   if b<5 then burst(f) else trl=0.5 end
   if zap then G.shake,G.hs,G.busy,it[8]=0.8,4,0.45,0.3 end
   -- a thrash you leave alone pulls as hard as a good yank would;
   -- with a yank window it lands when the window shuts, unless you yanked
   if yw>0 then pend=1 else ten+=b==3 and 0.25 or 0.15 end
  elseif warn<=0 and st<=0.6 then
   -- purple: about a third of build-ups are shocks, never two in a row
   if b==5 then zap=not zap and rnd()<0.8+(lvl-7)*0.03 end
   warn=0.6 fx(zap and 40 or 7,1) if zap then G.busy=0.55 end if b==4 then coach(8) end
  end
 end
 warn=max(warn-dt)
 surge=max(surge-dt)
 -- pink splits in two at half strength
 if b==3 and hp<0.5 and not sp then
  for g in all(fish) do
   if g~=f and g.s~="hooked" then
    sp=1 G.f2=g g.kind=3 g.x,g.y=f.x,f.y hook(g,1)
    local n=g.d n.hp,n.sp,n.a=hp,1,a+0.5 fx(39,1)
    break
   end
  end
 end
 -- yank in the narrow window just after it starts thrashing: rips a chunk off
 -- and the line goes red. yank any other time and it fights back
 yw-=dt
 -- yellow's window starts wide and tightens wave by wave
 win=yw>(yel and .05+e*.017 or .05) and yw<(yel and .45-e*.014 or .35) and not yk
 if win and yel then coach(9) end
 if pend and yw<=0.05 then
  pend=nil
  if not yk then ten+=b==3 and 0.25 or 0.15 end
 end
 if zp and not stn then
  rod.yt=0.35 yk=1 G.shake=0.45
  if win then
   hp-=(yel and 0.22 or 0.2)*(it[3]>0 and 1.5 or 1) ten+=b==3 and 0.25 or 0.15 yf=0.5 G.hs=5
   if b<5 then burst(f) spark(f.x,f.y,14) else trl=0.5 end fx(5,1)
   win=nil
  else
   if b==4 and lvl>3 then snap(f) return end
   ten+=0.6 yb=0.4 hp=min(1,hp+0.06) spark(f.x,f.y,10,true) fx(14,1)
  end
 end
 hp=mid(0,hp-(reeling and rates[b]*1.5*pull*(surge>0 and 1.4 or 1)*(it[3]>0 and 2 or 1) or -0.025)*dt,1)
 ft+=dt
 -- a long fight wears the line: from 40s (snapping by 70s) on early waves,
 -- tightening each wave to 26s (snapping by 42s) from wave 9
 local fl=(ft-40+e*2)/(30-e*2)
 fz=fl>0
 ten=mid(max(0,fl),ten+(reel and (surge>0 and 1.25 or 0.24)*(it[2]>0 and 0.4 or 1)*(f2 and 0.5 or 1) or -0.5)*dt,1)
 if reeling and rnd()<0.4 then fx(6) end
 if b==5 and rnd()<0.1 then fx(42) end
 -- an alarm when the line is about to go
 if ten>0.7 then coach(5) al-=dt if al<=0 then al=0.3 fx(16,1) end end
 -- it tows the boat; leaning away holds you steadier
 local tug=(surge>0 and (yel and 75 or 55) or 20)*(good and 0.4 or 1)
 k.vx-=awx*tug*dt k.vy-=awy*tug*dt
 if rnd(5)<1 then wake(8,5) end
 -- every heave of the rod lands
 if reel then
  local hv=sin(tt*1.43)
  if hv>0.97 and not heaved then G.heaved=1 G.shake=max(shake,0.06) fx(13) ripple(7,f.x,f.y)
  elseif hv<0.5 then G.heaved=nil end
 end
 -- the ring breaks off a piece at a time
 local n=ceil(hp*12)
 if n<segs then
  segs=n fx(9,1,max(11-n)) G.shake=max(shake,0.08)
  local u,v=pol(f.x,f.y,n/12,8) spark(u,v,6)
 end
 if ten>=1 then snap(f) elseif hp<=0 then land(f) end
end

function fx(n,imp,o)
 if imp or busy<=0 then
  if o then sfx(n,3,o,1) else sfx(n,3) end
  if imp then busy=0.3 end
 end
end

function endfight(f)
 local g=f2 f2=nil
 if f~=g then
  if g then rod.f=g
  else if not tut then music(4,500,7) end rod.s,rod.f,it[7]="idle",nil,0 end
 end
end

function snap(f)
 local tx,ty=pol(k.x,k.y,rod.ra,6)
 for i=0,10 do spark(lerp(tx,f.x,i/10),lerp(ty,f.y,i/10),2,true) end
 T("shake=0.5,cmb=0",_ENV) fx(10,1)
 f.d=nil flee(f)
 endfight(f)
end

function land(f)
 if f.kind>1 then cmb=min(cmb+1,8) end
 local p=(pts[f.kind]>>16)*lvl*max(cmb,1)*(gh>0 and 2 or 1)
 gh=max(gh-1)
 score+=p timer+=12
 for j=1,#need do if split(need,1)[j]==f.kind then need=sub(need,1,j-1)..sub(need,j+1) break end end
 burst(f,true)
 shake=0.3 fx(11,1)
 ban="+"..tostr(p,2)..(cmb>1 and " x"..cmb or "") bant=2
 T("s=gone,rs=4",f) f.d=nil coach(6)
 -- it leaves something behind, better from the hard ones
 add(pups,{x=f.x,y=f.y,pk=rnd(split(split("111;454;666;232;323",";",false)[f.kind],1)),life=30})
 endfight(f)
end

-->8
-- draw

function _draw()
 cls(it[8]>0 and 1 or 0)
 hd=rod.f and rod.f.d
 camx=k.x-k.y-64 camy=(k.x+k.y)/2-72
 if shake>0 then camera(rnd(3)-1.5,rnd(3)-1.5) else camera() end
 if state=="title" then
  camera()
  bigtxt("phosphor",30)
  print("d r e a m",46,48,rbow(tt*4))
  local b="best "..tostr(best,2)
  print(b,64-#b*2,66,6)
  print("arrows paddle / lean away\nz  hold+release to cast\nz  hook / yank when it thrashes\nx  hold to reel / sonar",8,84,13)
  if bl(2) then print("press z",50,120,7) end
  return
 end
 -- faint wave marks, fixed to the water
 local cx,cy=flr(k.x/12),flr(k.y/12)
 for gx=cx-9,cx+9 do
  for gy=cy-9,cy+9 do
   local h=(gx*37+gy*91)%97/97
   if h<0.32 then
    local x,y=I(gx*12+h*40%12,gy*12+h*71%12)
    if far(x,y)<68 then line(x,y,x+2,y,(tt*0.35+h*3)%1<0.12 and 13 or 1) end
   end
  end
 end
 -- stars on the black water
 for s in all(stars) do
  local b=sin(tt*s.sp+s.ph)
  if b>0 then P(b>0.5 and 6 or 13,s.x,s.y) end
 end
 for r in all(ripples) do
  local n=max(8,flr(r.r*4))
  for i=0,n-1,2 do
   P(r.r<r.m*0.5 and 12 or 1,pol(r.x,r.y,i/n,r.r))
  end
 end
 if sonar then
  local n=mid(24,flr(sonar.r*1.6),64)
  for i=0,n-1,2 do
   P(rbow(i/4+tt*20),pol(sonar.x,sonar.y,i/n,sonar.r))
  end
 end
 for e in all(echoes) do
  local x,y=I(e.x,e.y)
  if far(x,y)<=60 and (e.life>=1.2 or not bl(8)) then
   rip(x,y,e.c,e.seed)
  end
 end
 foreach(rings,draw_ring)
 for p in all(pups) do
  local x,y=I(p.x,p.y,5)
  y+=sin(tt*0.8+p.x/50)*1.5
  if p.life>3 or bl(8) then
   local c=pc[p.pk]
   for i=-3,3 do local w=3-abs(i) pset(x+w,y+i,c) pset(x-w,y+i,c) end
   print(split"t,s,p,l,g,h"[p.pk],x-1,y-2,7)
   pset(x,y+6,1)
  end
 end
 -- fish behind the boat, the boat, then fish in front of it
 for p=0,1 do
  if p>0 then draw_kayak() end
  for f in all(fish) do if f.s~="gone" and (f.x+f.y<k.x+k.y)==(p<1) then draw_fish(f) end end
 end
 for p in all(parts) do
  local _ENV=p
  P(red==2 and rnd{7,12,13} or red and (bl(20) and 8 or 7) or (life>0.7 and 7 or rbow(c+tt*24)),x,y,z)
 end
 camera()
 -- hud
 print(tst and "wave" or "wave "..lvl,2,2,6)
 if tst then circ(24,4,2,6) circ(28,4,2,6) end
 for i=1,#need do circfill(i*6-2,11,2,chc[split(need,1)[i]]) end
 if hn>0 then for i,l in pairs(split(hint,"|")) do print(l,64-#l*2,38+i*7,7) end end
 local ts=flr(max(timer,0))..""
 print(ts,126-#ts*4,2,timer<10 and bl(4) and 8 or 7)
 local sc=tostr(score,2)
 print(sc,64-#sc*2,2,10)
 if cmb>1 then print("x"..cmb,62,9,9) end
 local yy=110
 if gh>0 then print("gold x"..gh,2,yy,10) yy-=7 end
 for i=2,5 do
  local v=it[i]
  if v>0 then print(split"x,steel,power,lure,glow"[i],2,yy,pc[i]) rectfill(23,yy+1,23+v*1.5,yy+3,pc[i]) yy-=7 end
 end
 if state=="over" then
  rectfill(14,30,113,92,0) rect(14,30,113,92,rbow(tt*6))
  bigtxt("game over",36)
  print("score "..tostr(score,2),40,58,10) print("best  "..tostr(best,2),40,66,7)
  if ot<=0 and bl(2) then print("z: again",48,80,6) end
 end
 -- echoes you can't see: arrows on the edge
 for e in all(echoes) do
  local x,y=I(e.x,e.y)
  local dx,dy,m=x-64,y-64,far(x,y)
  if m>60 then
   local s=58/m
   local ex,ey,a=64+dx*s,64+dy*s,atan2(dx,dy)
   color(e.c) line(ex,ey,pol(ex,ey,a,-3)) pset(ex,ey,7)
  end
 end
 -- tension: the tighter of the two lines
 if hd then
  local t,fz=max(hd.ten,f2 and f2.d.ten or 0),hd.fz or f2 and f2.d.fz
  rectfill(33,119,94,124,0)
  rect(33,119,94,124,(t>0.7 or fz) and bl(10) and 8 or 5)
  for i=0,19 do
   rectfill(35+i*3,121,36+i*3,122,i<=t*20-1 and (t>0.7 and 8 or rbow(i-tt*10)) or 1)
  end
 end
 if bant>0 then bigtxt(ban,28) end
 if ct then
  rectfill(0,93,127,117,0) rect(0,93,127,117,6)
  for i=1,2 do print(ct[i],64-#ct[i]*2,88+i*8,7) end
  -- blinking marker: press a button to carry on
  if ctm<=0 and bl(2) then line(62,111,66,111,7) line(63,112,65,112,7) pset(64,113,7) end
 end
end

-- a little fish: a chain of blobs and a forked tail, facing where it swims,
-- the swimming wave running down to the tail (w: how fast it beats)
function body(f,c,w)
 local h,dx,dy=f.h or 0,f.x-(f.ox or f.x),f.y-(f.oy or f.y)
 if abs(dx)+abs(dy)>0.05 then h+=wrapa(atan2(dx,dy)-h)*0.3 end
 f.h,f.ox,f.oy=h,f.x,f.y
 local x,y=f.x,f.y
 local u,v=I(x,y,1)
 for i=1,5 do
  local a=h+sin(tt*w-i*0.12)*i*0.03
  x,y=pol(x,y,a,-1.6)
  local p,q=I(x,y,1)
  line(u,v,p,q,c) if i<4 then line(u,v+1,p,q+1,c) end
  u,v=p,q
  if i>4 then for s=-1,1,2 do local m,n=I(pol(x,y,a+s*0.12,-2.5))  line(u,v,m,n-1,c) end end
 end
end

function rip(x,y,c,s)
 for j=0,1 do
  local p=(tt*1.1+s+j/2)%1
  for i=0,13,2 do E(x,y,i/14,1+p*6,p<0.6 and c or 1) end
 end
end

function draw_fish(f)
 local _ENV=f
 local x,y=I(x,y,3)
 if d then
  local _ENV=d
  body(f,win and 7 or yb>0 and bl(20) and 8 or surge>0 and bl(16) and 7 or 1,surge>0 and 4 or 1.5)
  -- purple: static crawling over its body, thicker while a shock is live
  if f.kind==5 then
   local s=zap and (surge>0 and 10 or warn>0 and 8) or 6
   if zap and surge>0 then circfill(x,y,2,7) circ(x,y,(0.5-surge)*36,bl(20) and 7 or 12) end
   for i=1,s do pset(x+rnd(s)-s/2,y+rnd(s/2)-s/4,rnd{7,12,13}) end
  end
  if bw then
   local u,v=I(2*k.x-f.x,2*k.y-f.y,3)
   circ(u,v,tb*20,bl(16) and 7 or 12)
  end
  if warn>0 then
   for i=0,27,2 do E(x,y,i/28,4+warn/0.6*14,7) end
  end
  if yf>0 then
   yf-=dt
   for i=0,31 do E(x,y,i/32,(0.5-yf)*70,f.kind==5 and rnd{7,12,13} or rbow(i+tt*30)) end
   circfill(x,y,yf*16,7)
  end
  yb-=dt
  if win then print("z",x-1,y-16,7)
  elseif warn+surge>0 and bl(10) then print("!",x-1,y-16,surge>0 and 8 or 7) end
 elseif seen>0 then
  rip(x,y+3,seen>0.3 and chc[kind] or 1,seed)
 end
end

function draw_kayak()
 local X,Y=I(k.x,k.y)
 local q=flr(k.a*32+0.5)%32
 if it[7]>0 and bl(8) then pal(6,7) pal(5,7) end
 sspr(q%5*24,flr(q/5)*16,24,16,X-12,Y-8)
 pal()
 local ca,sa=cos(k.a),sin(k.a)
 local fwd=(ca+sa)/2
 away=fwd<-0.05
 acc=rod.f and chc[rod.f.kind] or 12
 -- he leans back into each heave
 rg=hd and btn(5) and it[7]<=0 or rod.yt>0
 hv=rg and max(sin(tt*1.43),rod.yt*6) or 0
 kx0,ky0=flr(X)+flr(-(ca-sa)*hv*1.3+0.5),flr(Y)+flr(-fwd*hv*1.3-hv*0.5+0.5)
 hx0,hy0=kx0,ky0-2
 local tool=draw_rod
 if rod.s=="idle" then
  tool=draw_paddle
  if state=="play" then
   local r=12+(rod.ch or 0.5)*30
   local x,y=S(0,pol(0,0,k.a,r))
   local c=rod.ch and 7 or 5
   line(x-1,y,x+1,y,c-4) pset(x,y,c)
  end
  local yaw=k.a+0.25-(k.pad and sin(k.stroke)*0.05 or -0.016)
  local roll=k.pad and cos(k.stroke) or 0.1
  local dx,dy=cos(yaw),sin(yaw)
  e1={dx*3.6,dy*3.6,1-roll*2} e2={-dx*3.6,-dy*3.6,1+roll*2}
  g1={1-roll*0.4,dx*1.4,dy*1.4} g2={1+roll*0.4,-dx*1.4,-dy*1.4}
 end
 if away then tool() draw_guy() else draw_guy() tool() end
 if tool==draw_rod then
  draw_line()
  if f2 then draw_line(f2) end
 elseif k.pad then
  -- splash when a blade goes in
  for i,e in pairs{e1,e2} do
   if e[3]<0 and k.ez[i]>=0 then
    local t=1/(1-e[3])
    local x,y=k.x+e[1]*t,k.y+e[2]*t
    ripple(4,x,y)
    for j=1,3 do part(x,y,0.5,rnd(10)-5,rnd(10)-5,12+rnd(12),0.4,j) end
   end
   k.ez[i]=e[3]
  end
 end
end

function draw_guy()
 -- stunned: he blinks white with the boat, static crawls on him
 local c=it[7]>0 and bl(8) and 7 or 5
 line(kx0,ky0,kx0,ky0-3,c) pset(kx0+1,ky0-1,c)
 if it[7]>0 then
  for i=1,3 do pset(kx0+rnd(7)-3,ky0-rnd(6),rnd{7,12}) end
  if bl(4) then print("mash z",kx0-11,ky0-14,7) end
 end
 -- sweat flies off him while he's reeling well
 if hd and rl then
  local t=tt*2.5%1
  local h=ky0-5-t*4+t*t*8
  for u in all{-1-t*4,1+t*3} do pset(kx0+u,h,7) pset(kx0+u,h+1,12) end
 end
end

function draw_paddle()
 local function seg(g,e)
  local x0,y0=S(unpack(g))
  local x1,y1=S(max(e[3],0),e[1],e[2])
  line(x0,y0,x1,y1,acc)
  line(x1,y1,x1+1,y1,e[3]<0 and 1 or acc)
  if e[3]<0 then color(7) pset(S(0,e[1]*0.8,e[2]*0.8)) end
  return x0,y0
 end
 local ax,ay=seg(g1,e1) local bx,by=seg(g2,e2)
 line(ax,ay,bx,by,acc)
 line(hx0,hy0,ax,ay,5) line(hx0,hy0,bx,by,5)
end

function draw_rod()
 local _ENV=rod
 local side=sin(ra-k.a)>0 and -1 or 1
 local da=ra+(rg and (0.75+hv*0.45) or 0)*side*0.3
 local fa=k.a+wrapa(ra-k.a)*0.4
 local bw=1.4-(rg and 1+hv*1.2 or 0)*0.4
 local bxw,byw=pol(0,0,fa,bw)
 local hx,hy=S(1,bxw,byw)
 local len=(2.5+7*up)*(rg and 0.9 or 1)
 local mx,my=S(1+(7+(rg and 4+hv*2 or 0))*up,pol(bxw,byw,da,len*0.5))
 local yb=len*(1-yt*2.6)
 G.rtx,G.rty=S(1+(8+(rg and 3+hv*2 or 0)-(hd and mid(0,0.35+hd.ten*0.5+(hd.surge>0 and 0.4 or 0),1) or 0)*4)*up,pol(bxw,byw,ra,yb))
 local px,py=hx,hy
 for i=1,8 do
  local t=i/8
  local x=lerp(lerp(hx,mx,t),lerp(mx,rtx,t),t)
  local y=lerp(lerp(hy,my,t),lerp(my,rty,t),t)
  line(px,py,x,y,t<0.85 and acc or 7)
  px,py=x,y
 end
 if not away then
  line(hx0,hy0,hx,hy,5) line(hx0,hy0,lerp(hx,mx,0.25),lerp(hy,my,0.25),5)
 end
end

function draw_line(f)
 local _ENV=rod
 f=f or rod
 local d=f.d or hd
 local bx,by=I(f.x,f.y)
 if s=="cast" then
  local t=min(tm/0.5,1)
  bx,by=lerp(rtx,bx,t),lerp(rty,by,t)-abs(sin(t*0.5))*14
 end
 local n=max(6,flr(dist(bx-rtx,by-rty)/2))
 local sag=d and 2 or s=="cast" and 0 or 4
 for i=0,n do
  local t=i/n
  local arc=abs(sin(t*0.5))
  local w,c=0,6
  if d then
   local z=d.zap and d.warn+d.surge>0
   w=sin(i*0.27+tt*7)*(d.ten*2+(d.surge>0 and 1 or 0))*arc+(z and (rnd(3)-1.5)*(d.surge>0 and 2.5 or 1) or 0)
   c=z and rnd{7,12} or d.yf>0 and 7 or d.yb>0 and 8 or d.ten>0.7 and ((i+flr(tt*30))%2==0 and 8 or 7) or rbow(i/2-tt*24)
  end
  pset(lerp(rtx,bx,t),lerp(rty,by,t)+arc*sag+w,c)
 end
 if d and d.zap and d.surge>0 then
  for q=0,1 do
   local px,py=bx,by
   for j=1,6 do
    local qx,qy=lerp(bx,rtx,j/6)+rnd(6)-3,lerp(by,rty,j/6)+rnd(6)-3
    if j>5 then qx,qy=rtx,rty end
    line(px,py,qx,qy,q>0 and 12 or 7) px,py=qx,qy
   end
  end
 end
 -- sparks run up the line while you're reeling well
 if d and rl then
  for j=0,2 do local t=(tt*1.6+j/3)%1 circfill(lerp(bx,rtx,t),lerp(by,rty,t)+abs(sin(t*0.5))*sag,0,7) end
 end
 if not d then
  local dip=s=="wait" and tm-nib<0.15 and 1 or 0
  if s=="bite" then
   dip=2
   print("!",bx-1,by-12,bl(12) and 8 or 10)
  end
  pset(bx,by-1+dip,14) pset(bx,by+dip,7)
 end
end

function draw_ring(r)
 local _ENV=r
 local u,v=I(x,y)
 local span=(big and 1.4 or 0.9)*0.85
 for q=0,big and 3 or 1 do
  local e=age-q*0.13
  if e>0 and e<span then
   local kk=e/span
   local rad=(big and 48 or 28)*(1-(1-kk)^3)+2
   local n=mid(20,flr(rad*2.2),72)
   for j=0,n-1 do
    if kk<=0.45 or (j+q)%2<1 then
     P(rbow(j/2+tt*26+q*2),pol(x,y,j/n+q*0.06,rad))
    end
   end
  end
 end
 -- starburst at the centre
 if age<0.35 then
  local s=(big and 7 or 4)*(1-age/0.35)
  for q=0,s do
   local c=q<s*0.4 and 7 or rbow(q+tt*26)
   for i=-1,1,2 do pset(u+i*q*1.6,v-2,c) pset(u,v-2+i*q*0.8,c) end
  end
 end
 -- the tall catch beam
 if big and age<0.7 then
  local kk=age/0.7
  for z=0,flr(40*(1-kk*kk)) do
   if kk<=0.5 or z%2<1 then pset(u,v-z,rbow(z/4+tt*26)) end
  end
 end
end

-- double-size text, centred, each letter its own colour
function bigtxt(s,y)
 for i=1,#s do
  print("\6w\6t"..sub(s,i,i),56+i*8-#s*4,y,rbow(i+tt*12))
 end
end
__sfx__
010a00003506035055000000000035025000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
010500003e03500000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
010300001e631266312c6250000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
010300003903500000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
010400003e350000003e3550000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
01030000142711a27120271262712c271322650000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
010200003a64500000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
010300001c3511f3512235125351283512b3512e35131351343510000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
010500000e6730c2730a6630864500000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
010600002436526365283652b3652d36530365323653436537365393653c3653e3650000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
0104000034671286711a2710c66500000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
0105000026360293602d3603236035360393603e3753e345000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
010600001e62500000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
01040000102630c635000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
010500001e03118025000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
010400003033037335000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
010300003c350000003c3550000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
010300003035034350373503c3503f355000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
010300003a33500000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
0106000024251212511e2511a25116251122510e24500000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
010a0000100733f6153f6253f6152a6753f6153f625286253f6153f615100733f6152a6753f615386353f615100733f6153f6253f6152a6753f6153f625286253f6153f615100733f6152a6753f6153f62528625
010a00000e7600e7520e7520e7520e7520e745000000e7651176011752117450f7600f7520f7520f7520f7450e7600e7520e7520e7520e7520e74500000000000a7600a7520a7520a7450c7600c7520c7520c745
010a00003464500000000000000000000000002643500000000000000000000000000000000000274350000000000000000000000000000000000026435000000000000000000000000000000000002443500000
010a0000100733f6153f6253f6152a6753f6153f6253f6153f61528625100733f6152a6753f6153f62528625100733f6153f6253f6152a6753f615100733f6153f61528625100733f6152a6753f615386353f615
011000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
010a00000e7600e7520e7451a7650e7600e745000000000013760137521375213745117601175211752117450f7600f7520f7520f7520f7520f745000000f7650e7600e7520e7520e7520e7520e7520e7520e745
010a00000000000000294350000000000000002743500000000000000000000000000000000000000000000000000000002943500000000000000026435000000000000000274350000000000000000000000000
010a0000100733f6153f625100732a6753f6153f625286253f6153f615100733f6152a6753f615386353f615100733f6153f625100732a6753f6153f625286253f6153f615100733f6152a6753f615386353f615
010a0000100733f6153f6253f6152a6753f6153f625286253f6153f615100733f6152a6753f6153f6253f615100733f6153f6253f6152a6753f6153f6253f6152a6252a6352a6452a6552a6652a6752a6752a675
010a00000e7600e7520e7520e7520e7520e7520e7520e7450f7600f7520f7520f7520f7520f7520f7520f74511760117521175211752117521175211752117450f7600f7520f7520f7450e7600e7520e7520e745
010a00000a7600a7520a7520a7450c7600c7520c7520c7450e7600e7520e7520e7450f7600f7520f7520f74511760117521175211745137601375213752137451576015752157521574516760167521675216745
010a00003273232732327323273233732337323373233732327323273232732327322e7322e7322e7322e7322d7322d7322d7322d7322d7322d73200000000002e7322e7322d7252d72500000000000000000000
010a00001e2211f221202212122122221232212422125221262212722128221292212a2212b2212c2212d2212e2212f221302213122132221332213422135221362313723138231392313a2313b2313c2313d231
011600001a0330000000000000003f6150000000000000003f6150000000000000003f6150000000000000002e6250000000000000003f6150000000000000003f6150000000000000003f615000001a02300000
011600000e7320e7320e7320e7320e7320e7320e7320e7320e7320e7320e7320e7320e7320e7320e7320e7250f7320f7320f7320f7320f7320f7320f7320f7250e7320e7320e7320e7320e7320e7320e7320e725
011600000000000000000000000026025260250000000000000000000000000000002702500000000000000000000000000000000000260252602500000000000000000000000000000024025000000000000000
011600001a0330000000000000003f6150000000000000003f6150000000000000003f6150000000000000002e6250000000000000003f6150000000000000003f6150000000000000003f615000001a02300000
011600000a7320a7320a7320a7320a7320a7320a7320a7320a7320a7320a7320a7320a7320a7320a7320a7250c7320c7320c7320c7320c7320c7320c7320c7250e7320e7320e7320e7320e7320e7320e7320e725
011600000000000000000000000029025000000000000000000000000000000000002702500000000000000000000000000000000000260250000000000000000000000000270250000000000000002402524025
010200003c0512c0411e6350000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
01040000243523764028352396402c3523b640303523d650343623f65038362416503c36243660403624566000000000000000000000000000000000000000000000000000000000000000000000000000000000
010400003f670323703f6702c2703d670263713f6701e2613a661182633865312243346350e225000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
010100003c635303253f6250000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
011000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
011000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
011000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
011000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
011000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
011000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
011000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
011000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
011000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
011000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
011000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
011000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
011000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
011000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
011000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
011000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
011000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
011000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
011000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
011000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
011000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
__music__
01 14151644
00 17191a44
00 1b1d1f44
02 1c1e2044
01 21222344
02 24252644
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344
00 41424344

