// Six-second original story. Run from a fresh project with an assets directory.
import SceneKit

let world = SCNScene()
let root = world.rootNode
typealias V = SCNVector3
func color(_ rgb: Int) -> NSColor {
    NSColor(srgbRed: CGFloat(rgb >> 16) / 255, green: CGFloat(rgb >> 8 & 255) / 255,
            blue: CGFloat(rgb & 255) / 255, alpha: 1)
}
@discardableResult
func part(_ parent: SCNNode, _ shape: SCNGeometry, _ at: V, _ rgb: Int, lit: Bool = false) -> SCNNode {
    let node = SCNNode(geometry: shape)
    let material = SCNMaterial()
    material.diffuse.contents = color(rgb)
    if lit { material.lightingModel = .constant }
    #if ANIME
    if !lit && parent !== root {
        material.lightingModel = .constant
        material.shaderModifiers = celPaint(rgb).shaderModifiers
    }
    #endif
    shape.materials = [material]
    node.position = at
    parent.addChildNode(node)
    return node
}
func motion(_ node: SCNNode, _ times: [NSNumber], _ points: [V], key: String = "position") {
    let path = CAKeyframeAnimation(keyPath: key)
    path.values = points.map { NSValue(scnVector3: $0) }
    path.keyTimes = times
    path.duration = 6
    path.usesSceneTimeBase = true
    path.isRemovedOnCompletion = false
    path.fillMode = .both
    node.addAnimation(path, forKey: key)
}
func camera(_ name: String, _ start: V, _ end: V, _ target: V, _ fov: CGFloat) {
    let node = SCNNode()
    node.name = name
    node.camera = SCNCamera()
    node.camera!.fieldOfView = fov
    node.camera!.zNear = 0.05
    node.camera!.wantsHDR = true
    node.camera!.bloomIntensity = 0.65
    node.camera!.bloomThreshold = 0.82
    node.camera!.vignettingIntensity = 0.45
    node.position = start
    node.look(at: target)
    root.addChildNode(node)
    motion(node, [0,1], [start,end])
}
func light(_ parent: SCNNode, _ type: SCNLight.LightType, _ at: V, _ rgb: Int, _ power: CGFloat) {
    let node = SCNNode()
    node.light = SCNLight()
    node.light!.type = type
    node.light!.color = color(rgb)
    node.light!.intensity = power
    node.position = at
    node.look(at: V(0,1,0))
    parent.addChildNode(node)
}

world.background.contents = color(0x0b1538)
world.fogStartDistance = 17
world.fogEndDistance = 47
world.fogColor = color(0x443568)
light(root, .ambient, V(0,5,1), 0xb5caff, 350)
light(root, .directional, V(-4,5,3), 0xffc49c, 980)
light(root, .directional, V(3,3,-4), 0x75dfff, 1400)
// Phnom Penh, Independence Monument. Reference photos in camera-production.md.
func plaza() {
    func block(_ x: Double, _ y: Double, _ z: Double, _ w: Double, _ h: Double, _ depth: Double, _ rgb: Int) {
        part(root, SCNBox(width: w,height: h,length: depth,chamferRadius: min(0.036,h/5)), V(x,y,z), rgb)
    }
    block(0,-0.23,-10,80,0.2,40,0x222737)
    for i in -6...6 {
        for j in -4...4 {
            block(Double(i)*0.84,-0.05,Double(j)*0.84,0.833,0.09,0.833, (i+j)%2 == 0 ? 0x72605c : 0x675659)
        }
    }
    block(0,0,-6,8,0.1,4.4,0x214736)
    for i in -18...18 {
        block(Double(i)*0.65,0.08,-10,0.65,0.21,0.36,i%2 == 0 ? 0xc43a25 : 0xffe3c0)
    }
    let stone = 0x9e4731
    for i in 0..<6 {
        let size = 6.6-Double(i)*0.68
        block(0,0.09+Double(i)*0.18,-15,size,0.18,size,stone)
    }
    for x in [-1.0,1.0] {
        for z in [-1.0,1.0] {
            block(x,2.12,-15+z,0.83,2.16,0.83,stone)
            for y in [1.22,2.99,3.19] { block(x,y,-15+z,1,0.19,1,0xc36439) }
        }
        light(root,.omni,V(x,1.5,-12.8),0xff8935,420)
    }
    for i in 0..<6 {
        let y = 3.3+Double(i)*0.75
        let w = 3.64-Double(i)*0.56
        block(0,y,-15,w,0.21,w,0x71352d)
        block(0,y+0.17,-15,w+0.13,0.12,w+0.13,0xe88c49)
        block(0,y+0.49,-15,w-0.48,0.57,w-0.48,stone)
        for j in 0...6 {
            let x = (Double(j)/6-0.5)*w
            for side in [-1.0,1.0] {
                let height = j == 0 || j == 6 ? 0.56 : 0.31
                part(root,SCNCone(topRadius: 0.015,bottomRadius: min(0.13,w/14),height: height),
                     V(x,y+0.21+height/2,-15+side*w/2),0xe69a55)
            }
        }
    }
    light(root,.omni,V(0,5.5,-12),0xffac56,630)
    part(root,SCNCone(topRadius: 0,bottomRadius: 0.28,height: 0.66),V(0,8.08,-15),stone)
    for side in [-1.0,1.0] {
        for i in 0..<7 {
            let x = side*(3+Double(i)*1.65)
            let h = Double(3+i*7%5)
            block(x,h/2,-26,1.6,h,2,0x273048)
            for j in 1..<Int(h)*2 {
                block(x,Double(j)/2,-24.98,1.28,0.15,0.05,j%3 == 0 ? 0xe6a66a : 0x567490)
            }
            let z = -10.8-Double(i%2)
            block(x,1,z,0.14,2,0.14,0x422a24)
            part(root,SCNSphere(radius: 1.03),V(x,2,z),0x164036)
            for k in 0..<10 {
                let a = Double(k)*2.4
                part(root,SCNSphere(radius: 0.035),V(x+0.83*cos(a),1.9+0.52*sin(a),z+0.86),
                     k%3 == 0 ? 0xff7041 : 0xffdf96, lit:true)
            }
        }
        for z in [-4.3,-8.4] {
            part(root,SCNCylinder(radius: 0.037,height: 2.72),V(side*2.28,1.36,z),0x192139)
            part(root,SCNSphere(radius: 0.135),V(side*2.28,2.77,z),0xffe3a4,lit:true)

        }
    }
}
plaza()

func travel(_ actor: SCNNode, _ times: [NSNumber], _ points: [V]) {
    motion(actor, times, points)
    let shadow = part(root, SCNCylinder(radius: 0.36, height: 0.006), V(), 0x382936)
    motion(shadow, times, points.map { V($0.x,0,$0.z) })
}
@discardableResult
func oval(_ parent: SCNNode, _ at: V, _ radii: V, _ rgb: Int) -> SCNNode {
    let node = part(parent, SCNSphere(radius: 1), at, rgb)
    node.scale = radii
    return node
}
func features(_ head: SCNNode, _ skin: Int, _ lead: Bool) {
    let hair = lead ? 0x271923 : 0x43212a
    let inward = lead ? 1.0 : -1.0
    oval(head, V(), V(0.33,0.38,0.32), skin)
    oval(head, V(0,0.16,-0.06), V(0.36,0.28,0.34), hair)
    oval(head, V(-0.09,0.26,0.15), V(0.25,0.117,0.18), hair).eulerAngles.z = 0.29
    if !lead { oval(head, V(0,0.38,-0.2), V(0.18,0.17,0.18), hair) }
    oval(head, V(0,-0.077,0.308), V(0.046,0.05,0.045), skin)
    for side in [-1.0,1.0] {
        oval(head, V(side*0.32,-0.03,0), V(0.055,0.086,0.055), skin)
        oval(head, V(side*0.126,0,0.288), V(0.074,0.057,0.03), 0xfff4e3)
        let gaze = side*0.126 + inward*0.014
        oval(head, V(gaze,0,0.31), V(0.042,0.051,0.026), 0x261725)
        part(head, SCNSphere(radius: 0.012), V(gaze-0.01,0.019,0.336), 0xffffff, lit: true)
        oval(head, V(side*0.125,0.103,0.275), V(0.082,0.016,0.017), hair).eulerAngles.z = -side*0.15
        oval(head, V(side*0.037,-0.165,0.284), V(0.044,0.011,0.012), 0x853c37).eulerAngles.z = side*0.22
        oval(head,V(side*0.288,0.109,0.084),V(0.043,0.118,0.077),hair)
    }
    oval(head,V(0.115,0.292,0.126),V(0.178,0.118,0.176),hair).eulerAngles.z = -0.38
}

// Elliptical cross sections give the clothing a continuous tapered silhouette.
func garment(_ parent: SCNNode, _ tint: Int, _ rings: [(Double,Double,Double)]) {
    var points = [V](), normals = [V](), triangles = [Int32]()
    for (i, ring) in rings.enumerated() {
        let (y,w,d) = ring
        let lower = rings[max(0,i-1)], upper = rings[min(i+1,rings.count-1)]
        for j in 0..<32 {
            let a = Double(j)*Double.pi/16, c = cos(a), s = sin(a)
            points.append(V(w*c,y,d*s))
            let slope = ((lower.1-upper.1)*c*c/w + (lower.2-upper.2)*s*s/d)/(upper.0-lower.0)
            let length = sqrt(c*c/(w*w)+s*s/(d*d)+slope*slope)
            normals.append(V(c/w/length,slope/length,s/d/length))
            if i > 0 {
                let n = Int32(i*32+j), m = Int32(i*32+(j+1)%32)
                triangles += [n-32,n,m,m,m-32,n-32]
            }
        }
    }
    let mesh = SCNGeometry(sources: [SCNGeometrySource(vertices: points),SCNGeometrySource(normals: normals)],
                           elements: [SCNGeometryElement(indices: triangles,primitiveType: .triangles)])
    part(parent,mesh,V(),tint)
}

func solo() {
    let skin = 0xe5a379, teal = 0x167a78, rib = 0x115657
    let body = SCNNode()
    root.addChildNode(body)
    body.position = V(-0.31,0,0)
    body.eulerAngles.y = 0.13
    oval(body,V(0,0,0),V(0.39,0.003,0.22),0x45363b)
    let chest = SCNNode()
    chest.position.y = 0.96
    body.addChildNode(chest)
    motion(chest,[0,0.32,0.45,0.64,0.82,1],
           [0.01,0.02,0.085,0.04,-0.02,0].map { V($0,0,0) },key:"eulerAngles")
    garment(chest,teal,[(-0.07,0.22,0.14),(-0.03,0.221,0.142),(0.015,0.21,0.143),
                        (0.05,0.225,0.155),(0.18,0.211,0.15),(0.41,0.232,0.156),
                        (0.578,0.265,0.144),(0.619,0.244,0.128),(0.635,0.106,0.11)])
    garment(chest,rib,[(-0.076,0.218,0.141),(-0.025,0.224,0.146)])
    oval(chest,V(0,0.60,-0.071),V(0.204,0.11,0.145),teal)
    garment(chest,skin,[(0.57,0.09,0.078),(0.66,0.062,0.059),(0.8,0.068,0.066)])
    oval(body,V(0,0.881,0),V(0.196,0.119,0.12),0x202c42)
    let head = SCNNode()
    chest.addChildNode(head)
    head.position = V(0,0.75,0)
    let face = SCNNode()
    head.addChildNode(face)
    #if CARTOON
    face.scale = V(0.73,0.76,0.76)
    face.position = V(0,0.087,0.031)
    _ = cartoonLead(face,skin:softPaint(skin))
    #elseif ANIME
    face.scale = V(0.82,0.82,0.82)
    face.position = V(0,0.084,0.025)
    _ = animeLead(face,skin:celPaint(skin))
    #else
    face.scale = V(0.47,0.5,0.47)
    face.position = V(0,0.128,0.03)
    features(face,skin,true)
    #endif
    motion(head,[0,0.26,0.4,0.55,0.68,0.85,1],
           [V(0.11,-0.12,0),V(0.04,0,0),V(0.38,0.42,-0.06),V(0.22,0.36,0),
            V(0.32,0.31,0.04),V(-0.04,0.29,0),V(-0.25,0.23,0)],key:"eulerAngles")
    for side in [-1.0,1.0] {
        let collar = oval(chest,V(side*0.092,0.602,0.044),V(0.12,0.05,0.089),teal)
        collar.eulerAngles.z = side*0.38
        part(chest,SCNCapsule(capRadius: 0.004,height: 0.196),V(side*0.045,0.482,0.158),0xbac1cc)
        oval(chest,V(side*0.045,0.579,0.154),V(0.012,0.012,0.007),0x767e8a)
        let leg = SCNNode()
        body.addChildNode(leg)
        leg.position.x = side*0.105
        leg.eulerAngles.z = -side*0.022
        garment(leg,0x202c42,[(0.065,0.065,0.075),(0.12,0.071,0.081),(0.145,0.067,0.078),
                              (0.32,0.085,0.093),(0.5,0.08,0.096),(0.54,0.09,0.099),
                              (0.81,0.104,0.112),(0.92,0.081,0.096),(0.96,0.04,0.05)])
        part(leg,SCNBox(width:0.147,height:0.04,length:0.29,chamferRadius:0.019),V(0,0.021,0.055),0xf2e9db)
        oval(leg,V(0,0.066,0.023),V(0.074,0.066,0.13),0xd4c6b7)
        oval(leg,V(0,0.051,0.112),V(0.073,0.041,0.086),0xece4da)
        let shoulder = SCNNode(), elbow = SCNNode(), hand = SCNNode()
        chest.addChildNode(shoulder)
        shoulder.position = V(side*0.231,0.576,0)
        shoulder.eulerAngles.z = side*0.12
        garment(shoulder,teal,[(-0.36,0.071,0.073),(-0.29,0.079,0.08),(-0.13,0.087,0.089),
                               (0,0.083,0.089),(0.045,0.069,0.069),(0.068,0.024,0.032)])
        shoulder.addChildNode(elbow)
        elbow.position.y = -0.335
        oval(elbow,V(),V(0.078,0.076,0.079),teal)
        garment(elbow,teal,[(-0.285,0.048,0.047),(-0.24,0.068,0.065),(-0.19,0.073,0.072),
                            (-0.09,0.076,0.077),(0,0.076,0.076)])
        part(elbow,SCNCylinder(radius:0.05,height:0.064),V(0,-0.296,0),rib)
        elbow.addChildNode(hand)
        hand.position.y = -0.316
        oval(hand,V(0,-0.052,0),V(0.054,0.073,0.032),skin)
        for (i,length) in [0.083,0.09,0.081,0.065].enumerated() {
            let x = Double(i)-1.5
            let digit = part(hand,SCNCapsule(capRadius:0.011,height:length),V(x*0.024,-0.093-length/2,0.009),skin)
            digit.eulerAngles = V(-0.26,0,x*0.078)
        }
        part(hand,SCNCapsule(capRadius:0.016,height:0.081),V(-side*0.052,-0.062,0.017),skin).eulerAngles.z = -side*0.55
        if side > 0 {
            motion(elbow,[0,0.29,0.42,0.56,0.69,0.84,1],
                   [-0.19,-0.3,-1.55,-1.83,-1.57,-1.89,-1.48].map { V($0,0.38,0) },key:"eulerAngles")
        } else { elbow.eulerAngles = V(-0.23,0,0.2) }
    }
}
func human(_ x: Double, _ shirt: Int, _ skin: Int) -> SCNNode {
    let body = SCNNode()
    root.addChildNode(body)
    let lead = x < 0
    let inward = lead ? 1.0 : -1.0
    body.eulerAngles.y = inward * 0.52
    oval(body, V(0,0.94,0), V(0.27,0.38,0.19), shirt)
    part(body, SCNCylinder(radius: 0.098,height: 0.29), V(0,1.30,0), skin)
    let head = SCNNode()
    body.addChildNode(head)
    head.position = V(0,1.61,0)
    features(head,skin,lead)
    for side in [-1.0,1.0] {
        let leg = SCNNode()
        body.addChildNode(leg)
        leg.position = V(side*0.12,0.73,0)
        part(leg, SCNCapsule(capRadius: 0.104,height: 0.72), V(0,-0.29,0), 0x253451)
        oval(leg, V(0,-0.65,0.049), V(0.113,0.086,0.18), 0xf3dec2)
        if !lead {
            motion(leg, [0,0.47,0.52,0.57,0.62,0.67,1],
                   [0,0,-0.55,0.55,-0.55,0,0].map { V(side*$0,0,0) }, key: "eulerAngles")
        }
        let arm = SCNNode()
        body.addChildNode(arm)
        arm.position = V(side*0.235,1.205,0)
        part(arm, SCNCapsule(capRadius: 0.089,height: 0.55), V(0,-0.194,0), shirt)
        oval(arm, V(0,-0.5,0), V(0.077,0.103,0.074), skin)
        oval(arm, V(-side*0.061,-0.48,0.036), V(0.035,0.054,0.033), skin)
        if side == inward {
            motion(arm, [0,lead ? 0.3 : 0.66,lead ? 0.41 : 0.76,0.87,1],
                   [-0.1,-0.1,-1.54,-1.88,-1.32].map { V($0,side*0.25,side*0.19) }, key: "eulerAngles")
        } else { arm.eulerAngles.z = side*0.18 }
    }
    motion(head, [0,0.28,0.4,0.55,0.68,0.8,1],
           [0.14,-0.1,0.32,0,0.28,0,-0.42].map { V($0,inward*0.23,0) }, key: "eulerAngles")
    return body
}
let single = CommandLine.arguments.dropFirst().elementsEqual(["--solo"])
precondition(single || CommandLine.arguments.count == 1, "Expected no arguments or --solo")
if single {
    #if CHIBI
    let lead = Chibi()
    root.addChildNode(lead.root)
    let joints = [lead.root,lead.torso,lead.head]+lead.arms+lead.legs+lead.shoes
    var tracks = Array(repeating: [NSValue](), count: joints.count)
    for f in 0...180 {
        let t = Double(f)/30
        lead.pose(t)
        lead.root.position = V(-0.24,0,-1.7+0.73024*t)
        lead.head.eulerAngles.y = 0.15*sin(t*1.4)
        for (i,joint) in joints.enumerated() { tracks[i].append(NSValue(scnMatrix4:joint.transform)) }
    }
    for (i,joint) in joints.enumerated() {
        let walk = CAKeyframeAnimation(keyPath:"transform")
        walk.values = tracks[i]
        walk.duration = 6
        walk.usesSceneTimeBase = true
        walk.isRemovedOnCompletion = false
        walk.fillMode = .both
        joint.addAnimation(walk, forKey:"walk")
    }
    #else
    solo()
    #endif
} else {
    let hero = human(-0.83,0xffad36,0xd78656)
    travel(hero, [0,1], [V(-0.83,0,0),V(-0.83,0,0)])
    let friend = human(0.83,0x28bdb0,0xf1af77)
    motion(friend, [0,0.59,0.67,1], [-1.42,-1.42,-0.52,-0.52].map { V(0,$0,0) }, key: "eulerAngles")
    travel(friend, [0,0.47,0.52,0.57,0.62,0.67,1],
           [V(2.7,0,0),V(2.7,0,0),V(2.24,0.08,0),V(1.77,0,0),
            V(1.3,0.08,0),V(0.83,0,0),V(0.83,0,0)])
}
let spark = part(root, SCNSphere(radius: 0.095), V(0,0,0), 0xffef9f, lit: true)
light(spark, .omni, V(0,0.03,0), 0xffa13d, 240)
for i in 0..<9 {
    let a = Double(i) * 2.4
    let mote = part(spark, SCNSphere(radius: 0.014), V(0,0,0), 0xffc863, lit: true)
    let drift = V(0.21*cos(a),0.17*sin(a),0.05)
    motion(mote, [0,0.38,0.5,0.67,0.83,1], [V(),V(),drift,V(),drift,V()])
}
if single {
    #if CHIBI
    motion(spark,[0,0.33,0.55,0.75,1],[V(3,2,-1.3),V(0.42,0.75,0.15),V(0.38,1,1.1),V(0.35,1.5,2),V(0.45,1.9,3.1)])
    for (name,x,d) in [("wide",-0.24,4.5),("spark",0.12,3.7),("pair",-0.65,4.8)] {
        let start=V(x,1.3,d-1.7)
        camera(name,start,V(x,1.3,d-1.7+0.73024*6),V(-0.18,0.63,-1.7),40)
    }
    #else
    motion(spark,[0,0.31,0.42,0.56,0.69,0.84,1],
           [V(3,3,1),V(1.6,2,1),V(0.26,1.37,0.49),V(0.24,1.52,0.48),
            V(0.25,1.39,0.48),V(0.25,1.75,0.49),V(0.37,2.16,0.42)])
    camera("wide",V(-0.28,1.55,4.5),V(-0.12,1.55,3.3),V(-0.18,0.87,0),48)
    camera("spark",V(0.66,1.58,2.95),V(0.45,1.58,2.58),V(0,1.41,0.15),44)
    camera("pair",V(0.28,1.4,2.8),V(0,1.4,4.7),V(0,0.95,0),46)
    #endif
} else {
    motion(spark, [0,0.3,0.4,0.55,0.66,0.8,1],
           [V(-5,3,1),V(-2,2,1),V(0.06,1.13,0.85),V(0.18,1.6,0.81),V(0,1.18,0.8),V(0,1.65,0.68),V(0,2.3,0.5)])
    camera("wide", V(-0.15,1.85,6), V(-0.15,1.85,3), V(-0.55,1.21,0), 51)
    camera("spark", V(0.45,1.24,4.3), V(0.45,1.24,3.25), V(-0.55,0.94,0), 50)
    camera("pair", V(0,1.45,4.4), V(0,1.45,7.1), V(0,1.53,0), 56)
}
#if CARTOON
root.enumerateChildNodes { node, _ in
    node.geometry?.materials.forEach(cartoonShade)
}
#endif
let url = URL(fileURLWithPath: "assets/first-light.scn")
precondition(!FileManager.default.fileExists(atPath: url.path))
precondition(world.write(to: url, options: nil, delegate: nil, progressHandler: nil))
