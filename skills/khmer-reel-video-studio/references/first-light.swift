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
    shape.materials = [material]
    node.position = at
    parent.addChildNode(node)
    return node
}
func motion(_ node: SCNNode, _ times: [NSNumber], _ points: [V]) {
    let path = CAKeyframeAnimation(keyPath: "position")
    path.values = points.map { NSValue(scnVector3: $0) }
    path.keyTimes = times
    path.duration = 6
    path.usesSceneTimeBase = true
    path.isRemovedOnCompletion = false
    path.fillMode = .both
    node.addAnimation(path, forKey: "travel")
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
world.fogStartDistance = 10
world.fogEndDistance = 29
world.fogColor = color(0x443568)
light(root, .ambient, V(0,5,1), 0xb5caff, 350)
light(root, .directional, V(-4,5,3), 0xffc49c, 980)
light(root, .directional, V(3,3,-4), 0x75dfff, 1400)
part(root, SCNSphere(radius: 1.46), V(1.55,6.25,-10), 0xffd7af, lit: true)
for i in 0..<110 {
    let x = Double(i * 47 % 137) / 6 - 11
    let y = Double(i * i * 7 % 163) / 12
    part(root, SCNSphere(radius: i % 4 == 0 ? 0.032 : 0.015), V(x,y,-12), 0xffe6cb, lit: true)
}
for i in 0..<26 {
    let x = Double(i % 13) * 1.55 - 9
    let height = CGFloat(20 + i * 29 % 37) / 10
    part(root, SCNCone(topRadius: 0, bottomRadius: 2, height: height),
         V(x,-0.4,i < 13 ? -9 : -5), i < 13 ? 0x503967 : 0x192b52)
}
part(root, SCNCylinder(radius: 3.9, height: 0.4), V(0,-0.21,0), 0x172744)
part(root, SCNTorus(ringRadius: 3.6, pipeRadius: 0.018), V(0,0,0), 0x67cde8, lit: true)

func travel(_ robot: SCNNode, _ times: [NSNumber], _ points: [V]) {
    motion(robot, times, points)
    let shadow = part(root, SCNCylinder(radius: 0.57, height: 0.012), V(), 0x081022)
    motion(shadow, times, points.map { V($0.x,0,$0.z) })
}
func robot(_ x: Double, _ shell: Int, _ eyes: Int) -> SCNNode {
    let body = SCNNode()
    root.addChildNode(body)
    body.position = V(x,0,0)
    body.eulerAngles.y = x < 0 ? 0.42 : -0.42
    for side in [-1.0,1.0] {
        part(body, SCNBox(width: 0.29,height: 0.23,length: 0.49,chamferRadius: 0.1),
             V(side*0.2,0.12,0.06), 0x344358)
        part(body, SCNCapsule(capRadius: 0.12,height: 0.48), V(side*0.48,0.63,0), shell)
    }
    part(body, SCNBox(width: 0.77,height: 0.72,length: 0.58,chamferRadius: 0.22), V(0,0.58,0), shell)
    let head = part(body, SCNBox(width: 1.24,height: 0.91,length: 0.94,chamferRadius: 0.3), V(0,1.39,0), shell)
    part(head, SCNBox(width: 1.08,height: 0.64,length: 0.28,chamferRadius: 0.14), V(0,0,0.38), 0x07142b)
    for dx in [-0.22,0.22] {
        part(head, SCNCapsule(capRadius: 0.061,height: 0.2), V(dx,0,0.53), eyes, lit: true)
    }
    part(head, SCNCylinder(radius: 0.023,height: 0.32), V(0,0.57,0), 0x687a90)
    part(head, SCNSphere(radius: 0.085), V(0,0.74,0), eyes, lit: true)
    return body
}
let hero = robot(-0.83,0xffad36,0x85ffff)
travel(hero, [0,0.35,0.47,0.52,1],
       [V(-0.83,0,0),V(-0.83,0,0),V(-0.83,0.14,0),V(-0.83,0,0),V(-0.83,0,0)])
let friend = robot(0.83,0xc8e5f5,0xffab56)
// Land on the final word, then settle with a smaller hop.
travel(friend, [0,0.57,0.60,0.63,0.65,0.667,0.69,0.715,1],
       [V(3.2,0,0),V(3.2,0,0),V(2.52,0.44,0),V(1.84,0.52,0),V(1.38,0.32,0),
        V(1.0,0,0),V(0.91,0.1,0),V(0.83,0,0),V(0.83,0,0)])
let spark = part(root, SCNSphere(radius: 0.095), V(0,0,0), 0xffef9f, lit: true)
light(spark, .omni, V(0,0.03,0), 0xffa13d, 240)
for i in 0..<9 {
    let a = Double(i) * 2.4
    let mote = part(spark, SCNSphere(radius: 0.014), V(0,0,0), 0xffc863, lit: true)
    let drift = V(0.35*cos(a),0.27*sin(a),0.05)
    motion(mote, [0,0.38,0.5,0.67,0.83,1], [V(),V(),drift,V(),drift,V()])
}
motion(spark, [0,0.3,0.4,0.55,0.66,0.8,1],
       [V(-5,3,1),V(-2,2,1),V(0.06,1.13,0.85),V(0.18,1.6,0.81),V(0,1.18,0.8),V(0,1.65,0.68),V(0,2.3,0.5)])
camera("wide", V(-0.15,1.85,6), V(-0.15,1.85,3), V(-0.55,1.46,0), 51)
camera("spark", V(0.45,1.24,4.3), V(0.45,1.24,3.25), V(-0.55,1.28,0), 50)
camera("pair", V(0,1.45,4.4), V(0,1.45,7.1), V(0,1.53,0), 56)
let url = URL(fileURLWithPath: "assets/first-light.scn")
precondition(!FileManager.default.fileExists(atPath: url.path))
precondition(world.write(to: url, options: nil, delegate: nil, progressHandler: nil))
