import SceneKit

// Original cartoon rig. The root travels while the torso, feet and head move independently.
final class Chibi {
    typealias P = SCNVector3
    let root=SCNNode(), torso=SCNNode(), head=SCNNode()
    var eyes=[SCNNode](), arms=[SCNNode](), shoes=[SCNNode](), legs=[SCNNode]()
    let skin=softPaint(0xffb579), cocoa=softPaint(0x281b32), navy=softPaint(0x22335b)
    let orange=softPaint(0xffa525), cuff=softPaint(0xe76829), cream=softPaint(0xfff4d8)

    @discardableResult
    func part(_ parent:SCNNode,_ p:P,_ size:P,_ paint:SCNMaterial,_ angle:Double=0,_ shape:SCNGeometry=SCNSphere(radius:1))->SCNNode {
        let n=SCNNode(geometry:shape)
        shape.materials=[paint]
        n.position=p
        n.scale=size
        n.eulerAngles.z=angle
        parent.addChildNode(n)
        return n
    }
    init() {
        root.addChildNode(torso)
        torso.addChildNode(head)
        head.position=P(0,0.59,0.025)
        let cheek=softPaint(0xff8167), fringe=softPaint(0x42263c)
        let shine=softPaint(0xffffff), pupil=softPaint(0x1b1329), honey=softPaint(0xb65c26)
        shine.lightingModel = .constant
        part(head,P(0,0.075,-0.075),P(0.478,0.431,0.398),cocoa)
        part(head,P(0,-0.035,0),P(0.439,0.391,0.378),skin)
        part(head,P(-0.094,0.318,0.13),P(0.382,0.18,0.284),cocoa,0.23)
        part(head,P(-0.16,0.29,0.24),P(0.265,0.113,0.151),fringe,0.42)
        part(head,P(0.264,0.248,0.114),P(0.156,0.231,0.211),cocoa,0.66)
        part(head,P(-0.04,0.437,0.03),P(0.096,0.178,0.081),cocoa,0.72)
        part(head,P(0.058,0.446,0.006),P(0.068,0.136,0.068),fringe,-0.53)
        part(torso,P(0,-0.19,0),P(0.236,0.125,0.188),navy)
        part(torso,P(),P(0.279,0.305,0.221),orange)
        part(torso,P(0,-0.174,0),P(0.252,0.069,0.191),cuff)
        part(torso,P(0,0.162,-0.093),P(0.319,0.146,0.214),cuff)
        part(torso,P(0,-0.062,0.201),P(0.129,0.104,0.028),cream)
        part(torso,P(0,-0.064,0.231),P(0.047,0.046,0.012),cuff)
        for s in [-1.0,1.0] {
            part(head,P(s*0.426,-0.091,0.008),P(0.072,0.095,0.063),skin)
            part(head,P(s*0.442,-0.09,0.058),P(0.032,0.054,0.012),cheek)
            part(head,P(s*0.406,0.101,0.084),P(0.046,0.155,0.113),cocoa,-s*0.14)
            let eye=SCNNode()
            head.addChildNode(eye)
            eyes.append(eye)
            eye.position=P(s*0.164,-0.052,0.348)
            eye.eulerAngles.y=s*0.345
            part(eye,P(0,0.006,0),P(0.102,0.119,0.046),cocoa)
            part(eye,P(),P(0.101,0.115,0.05),shine)
            let iris=part(eye,P(-s*0.009,0.002,0.041),P(0.079,0.103,0.035),cocoa)
            iris.name="iris"
            part(iris,P(0,-0.11,0.41),P(0.91,0.82,0.65),honey)
            part(iris,P(0,0.09,0.72),P(0.75,0.74,0.55),pupil)
            part(iris,P(-0.32,0.4,1.26),P(0.28,0.21,0.13),shine)
            part(iris,P(0.38,-0.32,1.23),P(0.12,0.1,0.07),shine)
            part(head,P(s*0.17,0.108,0.323),P(0.076,0.018,0.02),cocoa,-s*0.1).eulerAngles.y=s*0.37
            part(head,P(s*0.264,-0.163,0.273),P(0.064,0.028,0.012),cheek).eulerAngles.y=s*0.62
            let arm=SCNNode()
            torso.addChildNode(arm)
            arms.append(arm)
            arm.position=P(s*0.221,0.097,0)
            part(arm,P(0,-0.12,0),P(0.094,0.21,0.105),orange)
            part(arm,P(0,-0.244,0),P(0.094,0.056,0.098),cuff)
            part(arm,P(0,-0.312,0),P(0.082,0.092,0.086),skin)
            part(arm,P(-s*0.057,-0.294,0.044),P(0.037,0.056,0.045),skin,-s*0.3)
            let shoe=SCNNode()
            root.addChildNode(shoe)
            shoes.append(shoe)
            let box=SCNBox(width:0.225,height:0.063,length:0.336,chamferRadius:0.03)
            part(shoe,P(0,0.034,0.031),P(1,1,1),cream,0,box)
            part(shoe,P(0,0.089,0.02),P(0.112,0.092,0.159),softPaint(0xe44735))
            part(shoe,P(0,0.075,0.129),P(0.095,0.051,0.067),cream)
            legs.append(part(root,P(),P(0.096,0.24,0.096),navy))
        }
        part(head,P(0,-0.139,0.362),P(0.027,0.018,0.016),softPaint(0xe88152))
        let smile=softPaint(0x691f38)
        part(head,P(0,-0.213,0.333),P(0.069,0.045,0.012),smile).eulerAngles.x=0.51
        part(head,P(0,-0.23,0.332),P(0.045,0.018,0.008),softPaint(0xff7574)).eulerAngles.x=0.51
        part(head,P(0,-0.192,0.354),P(0.053,0.011,0.007),shine).eulerAngles.x=0.51
        pose(0)
    }
    func pose(_ t:Double) {
        let phase=t*1.12, wave=sin(phase*2*Double.pi)
        torso.position=P(0.028*wave,0.61+0.044*wave*wave,0)
        torso.eulerAngles.z = -0.041*wave
        for i in 0..<2 {
            let s=Double(2*i-1)
            let u=(phase+0.5*Double(i)).truncatingRemainder(dividingBy:1)
            let step=max(0,-sin(u*2*Double.pi))
            let reach=u<0.5 ? 0.163-0.652*u : -0.163*cos((u-0.5)*2*Double.pi)
            shoes[i].position=P(s*0.126,0.016+0.116*step,reach)
            let d=torso.position.y-0.22-shoes[i].position.y
            legs[i].position=P(s*0.126,shoes[i].position.y+0.108+d/2,reach/2)
            legs[i].scale.y=hypot(d,reach)/2+0.065
            legs[i].eulerAngles.x = -atan2(reach,d)
            arms[i].eulerAngles=P(reach*3.65-0.11,0,s*(0.35+0.055*wave))
        }
    }

    // Lively gesture layer for standing/seated acting: "idle", "wave", "point", "explain", "shrug", "shock", "think", "cheer".
    func gesture(_ style:String,_ t:Double,_ weight:Double=1.0) {
        let w=max(0.0,min(1.0,weight))
        let breath=sin(t*2.4), bob=sin(t*5.2)
        let blinkCycle=t.truncatingRemainder(dividingBy:3.4)
        let blink:Double = (blinkCycle>3.18 && blinkCycle<3.32) ? 0.14 : 1.0
        torso.position=P(0,0.61+0.014*breath,0)
        torso.eulerAngles=P(0,0,0.025*sin(t*1.6)*w)
        head.eulerAngles=P(0.03*breath*w,0.05*sin(t*1.3)*w,0.04*sin(t*1.9)*w)
        arms[0].eulerAngles=P(-0.18+0.06*breath,0,-0.30)
        arms[1].eulerAngles=P(-0.18-0.06*breath,0,0.30)
        for e in eyes { e.scale=P(1,blink,1) }
        switch style {
        case "wave":
            torso.eulerAngles.z = -0.06*w
            head.eulerAngles=P(-0.04*w,0.12*w,0.10*w)
            arms[1].eulerAngles=P(-2.55*w,0,(0.45+0.38*sin(t*10.5))*w)
        case "point":
            torso.eulerAngles=P(0.05*w,-0.22*w,0)
            head.eulerAngles=P(-0.03*w,0.18*w,0.04*w)
            arms[1].eulerAngles=P((-1.42+0.08*bob)*w,-0.25*w,0.15*w)
            arms[0].eulerAngles=P(-0.35*w,0,-0.32*w)
        case "explain":
            let alt=sin(t*6.4)
            torso.position.y=0.61+0.022*abs(alt)*w
            head.eulerAngles=P(0.08*sin(t*3.2)*w,0.14*sin(t*1.8)*w,0.08*alt*w)
            arms[0].eulerAngles=P((-0.95+0.32*alt)*w,0.20*w,(-0.42-0.18*alt)*w)
            arms[1].eulerAngles=P((-0.95-0.32*alt)*w,-0.20*w,(0.42-0.18*alt)*w)
        case "shrug":
            torso.position.y=0.61+0.035*w
            head.eulerAngles=P(0.05*w,0.18*sin(t*2.6)*w,0.16*w)
            arms[0].eulerAngles=P(-0.85*w,0,-0.95*w)
            arms[1].eulerAngles=P(-0.85*w,0,0.95*w)
        case "shock":
            torso.position=P(0,0.635*w+0.61*(1-w),-0.08*w)
            torso.eulerAngles.x = -0.14*w
            head.eulerAngles=P(-0.18*w,0,0.04*sin(t*22.0)*w)
            arms[0].eulerAngles=P(-2.35*w,0,-0.58*w)
            arms[1].eulerAngles=P(-2.35*w,0,0.58*w)
            for e in eyes { e.scale=P(1.16,1.22,1) }
        case "think":
            torso.eulerAngles=P(0.07*w,0.08*w,0.04*w)
            head.eulerAngles=P(0.10*w,-0.10*w,-0.14*w)
            arms[1].eulerAngles=P(-1.85*w,0.45*w,-0.12*w)
            arms[0].eulerAngles=P(-0.55*w,0,-0.25*w)
        case "cheer":
            let hop=abs(sin(t*7.5))
            torso.position.y=0.61+0.055*hop*w
            head.eulerAngles=P(-0.08*hop*w,0,0.06*sin(t*7.5)*w)
            arms[0].eulerAngles=P((-2.45-0.25*hop)*w,0,-0.45*w)
            arms[1].eulerAngles=P((-2.45-0.25*hop)*w,0,0.45*w)
            for e in eyes { e.scale=P(1.05,0.72,1) }
        default:
            break
        }
    }
}
