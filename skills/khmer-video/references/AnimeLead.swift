import SceneKit

func celPaint(_ rgb: Int) -> SCNMaterial {
    let m = SCNMaterial()
    m.diffuse.contents = NSColor(srgbRed: CGFloat(rgb >> 16)/255, green: CGFloat(rgb >> 8 & 255)/255,
                                 blue: CGFloat(rgb & 255)/255, alpha: 1)
    m.lightingModel = .constant
    m.isDoubleSided = true
    m.shaderModifiers = [.fragment: """
    #pragma body
    float3 n = normalize(_surface.normal);
    float d = dot(n,normalize(float3(-0.5,0.64,0.62)));
    float3 tone = mix(float3(0.62,0.48,0.55),float3(1.0),smoothstep(0.05,0.12,d));
    tone += 0.065*smoothstep(0.78,0.83,d);
    _output.color.rgb *= tone * mix(0.28,1.0,smoothstep(0.12,0.23,abs(n.z)));
    """]
    return m
}

// Attach to a head joint at eye level. The unscaled face is about 0.27 m wide.
func animeLead(_ head: SCNNode, skin: SCNMaterial) -> [SCNNode] {
    typealias P = SCNVector3
    let ink = celPaint(0x161428), hair = celPaint(0x26253b), sheen = celPaint(0x393953)
    let ear = celPaint(0xc87152), lip = celPaint(0x793b3a)
    @discardableResult
    func oval(_ parent: SCNNode, _ at: P, _ size: P, _ mat: SCNMaterial, _ angle: Double = 0) -> SCNNode {
        let sphere = SCNSphere(radius: 1)
        sphere.materials = [mat]
        let n = SCNNode(geometry: sphere)
        n.position = at
        n.scale = size
        n.eulerAngles.z = angle
        parent.addChildNode(n)
        return n
    }
    // Sweep elliptical sections along curved contours for the jaw and tapered locks.
    func sweep(_ parent: SCNNode, _ mat: SCNMaterial, _ rings: [(P,Double,Double)], horizontal: Bool = false) {
        var points = [P](), normals = [P](), indices = [Int32]()
        for (i,ring) in rings.enumerated() {
            let (p,w,h) = ring
            for j in 0..<40 {
                let a = Double(j)*Double.pi/20, c = cos(a), s = sin(a)
                let x = horizontal ? 0 : w*c, y = horizontal ? w*c : 0
                points.append(P(p.x+x,p.y+y,p.z+h*s))
                let length = hypot(h*c,w*s)
                normals.append(P(horizontal ? 0 : h*c/length,horizontal ? h*c/length : 0,w*s/length))
                if i > 0 {
                    let k = Int32(i*40+j), l = Int32(i*40+(j+1)%40)
                    indices += [k-40,k,l,l,l-40,k-40]
                }
            }
        }
        let mesh = SCNGeometry(sources:[SCNGeometrySource(vertices:points),SCNGeometrySource(normals:normals)],
                               elements:[SCNGeometryElement(indices:indices,primitiveType:.triangles)])
        mesh.materials = [mat]
        parent.addChildNode(SCNNode(geometry:mesh))
    }
    sweep(head,skin,[(P(0,-0.158,0.074),0.001,0.001),(P(0,-0.151,0.064),0.033,0.039),
                     (P(0,-0.122,0.032),0.073,0.082),(P(0,-0.083,0.008),0.111,0.115),
                     (P(0,-0.024,0),0.134,0.135),(P(0,0.052,0),0.136,0.139),
                     (P(0,0.119,0),0.113,0.12),(P(0,0.157,0),0.01,0.015)])
    oval(head,P(0,0.072,-0.043),P(0.154,0.142,0.15),ink)
    func lock(_ a:P,_ b:P,_ c:P,_ width:Double,_ mat:SCNMaterial) {
        var path=[(P,Double,Double)]()
        for i in 0...14 {
            let t=Double(i)/14, u=1-t
            let p=P(a.x*u*u+2*b.x*u*t+c.x*t*t,a.y*u*u+2*b.y*u*t+c.y*t*t,a.z*u*u+2*b.z*u*t+c.z*t*t)
            let w=width*(0.012+pow(sin(.pi*t),0.78)*(1.45-t))
            path.append((p,w,w*0.68))
        }
        sweep(head,mat,path)
    }
    for s in [-1.0,1.0] {
        oval(head,P(s*0.133,-0.04,0),P(0.024,0.04,0.021),skin,-s*0.28)
        oval(head,P(s*0.139,-0.039,0.017),P(0.011,0.022,0.006),ear,-s*0.28)
        lock(P(0,0.21,0),P(s*0.16,0.153,-0.06),P(s*0.17,0.049,-0.036),0.056,ink)
        lock(P(s*0.062,0.178,0),P(s*0.167,0.111,0.059),P(s*0.126,-0.041,0.046),0.038,hair)
        lock(P(s*0.125,0.11,-0.059),P(s*0.17,0.013,-0.075),P(s*0.114,-0.091,-0.067),0.026,ink)
    }
    lock(P(0.103,0.166,0.064),P(-0.04,0.232,0.105),P(-0.16,0.088,0.056),0.079,hair)
    lock(P(0.034,0.217,0.044),P(-0.083,0.158,0.123),P(-0.139,0.025,0.085),0.049,ink)
    lock(P(0.066,0.187,0.066),P(-0.01,0.132,0.168),P(-0.102,0.014,0.122),0.052,hair)
    lock(P(0.077,0.175,0.068),P(0.002,0.112,0.172),P(-0.021,0.023,0.148),0.035,ink)
    lock(P(0.061,0.184,0.049),P(0.119,0.157,0.116),P(0.128,0.016,0.089),0.048,hair)
    lock(P(0.059,0.16,0.06),P(0.045,0.115,0.151),P(0.088,0.04,0.12),0.026,ink)
    lock(P(-0.002,0.165,0.142),P(-0.049,0.13,0.177),P(-0.075,0.078,0.151),0.008,sheen)
    let white=celPaint(0xfff6ed), iris=celPaint(0x703e29), glint=celPaint(0xffffff)
    glint.shaderModifiers=nil
    var eyes=[SCNNode]()
    for s in [-1.0,1.0] {
        let eye=SCNNode()
        head.addChildNode(eye)
        eyes.append(eye)
        eye.position=P(s*0.055,-0.014,0.122)
        eye.eulerAngles=P(0,s*0.398,s*0.09)
        oval(eye,P(),P(0.036,0.017,0.009),white)
        oval(eye,P(-s*0.003,0.001,0.008),P(0.016,0.017,0.004),ink)
        oval(eye,P(-s*0.003,-0.002,0.011),P(0.0132,0.014,0.003),iris)
        oval(eye,P(-s*0.003,0.002,0.014),P(0.008,0.012,0.002),ink)
        oval(eye,P(-s*0.003-0.005,0.008,0.016),P(0.0037,0.0037,0.001),glint)
        sweep(eye,ink,[(P(-s*0.036,0,0.004),0.001,0.001),(P(-s*0.018,0.014,0.011),0.0025,0.002),
                       (P(s*0.013,0.017,0.012),0.0035,0.002),(P(s*0.032,0.012,0.007),0.003,0.002),
                       (P(s*0.042,0.014,0.002),0.0002,0.001)],horizontal:true)
        sweep(head,ink,[(P(s*0.02,0.019,0.137),0.002,0.002),(P(s*0.048,0.027,0.132),0.005,0.003),
                        (P(s*0.075,0.035,0.116),0.0045,0.003),(P(s*0.099,0.03,0.098),0.0004,0.001)],horizontal:true)
    }
    sweep(head,skin,[(P(0,-0.065,0.128),0.003,0.004),(P(0,-0.052,0.133),0.014,0.016),
                     (P(0,-0.007,0.133),0.005,0.001)])
    oval(head,P(0.004,-0.061,0.139),P(0.006,0.0015,0.002),ear,0.34)
    sweep(head,lip,[(P(-0.039,-0.089,0.117),0.0006,0.001),(P(-0.019,-0.094,0.121),0.0017,0.001),
                    (P(0.014,-0.094,0.122),0.0017,0.001),(P(0.04,-0.084,0.117),0.0005,0.001)],horizontal:true)
    return eyes
}

// Lively gesture & facial expression helper for any AnimeLead rig:
// styles: "idle", "wave", "point", "explain", "shrug", "shock", "think", "cheer".
func animeGesture(torso: SCNNode?, head: SCNNode, eyes: [SCNNode], arms: [SCNNode] = [], style: String, t: Double, weight: Double = 1.0) {
    typealias P = SCNVector3
    let w = max(0.0, min(1.0, weight))
    let breath = sin(t * 2.4), bob = sin(t * 5.2)
    let blinkCycle = t.truncatingRemainder(dividingBy: 3.2)
    let blink: Double = (blinkCycle > 3.04 && blinkCycle < 3.18) ? 0.12 : 1.0
    torso?.eulerAngles.z = 0.022 * sin(t * 1.6) * w
    head.eulerAngles = P(0.03 * breath * w, 0.05 * sin(t * 1.3) * w, 0.04 * sin(t * 1.9) * w)
    for e in eyes { e.scale = P(1, blink, 1) }
    if arms.count >= 2 {
        arms[0].eulerAngles = P(-0.16 + 0.05 * breath, 0, -0.26)
        arms[1].eulerAngles = P(-0.16 - 0.05 * breath, 0, 0.26)
    }
    switch style {
    case "wave":
        torso?.eulerAngles.z = -0.05 * w
        head.eulerAngles = P(-0.04 * w, 0.12 * w, 0.10 * w)
        if arms.count >= 2 { arms[1].eulerAngles = P(-2.48 * w, 0, (0.42 + 0.35 * sin(t * 10.5)) * w) }
    case "point":
        torso?.eulerAngles.y = -0.20 * w
        head.eulerAngles = P(-0.03 * w, 0.16 * w, 0.04 * w)
        if arms.count >= 2 {
            arms[1].eulerAngles = P((-1.40 + 0.08 * bob) * w, -0.22 * w, 0.14 * w)
            arms[0].eulerAngles = P(-0.34 * w, 0, -0.28 * w)
        }
    case "explain":
        let alt = sin(t * 6.4)
        head.eulerAngles = P(0.07 * sin(t * 3.2) * w, 0.14 * sin(t * 1.8) * w, 0.07 * alt * w)
        if arms.count >= 2 {
            arms[0].eulerAngles = P((-0.92 + 0.28 * alt) * w, 0.18 * w, (-0.38 - 0.15 * alt) * w)
            arms[1].eulerAngles = P((-0.92 - 0.28 * alt) * w, -0.18 * w, (0.38 - 0.15 * alt) * w)
        }
    case "shrug":
        head.eulerAngles = P(0.05 * w, 0.16 * sin(t * 2.6) * w, 0.14 * w)
        if arms.count >= 2 {
            arms[0].eulerAngles = P(-0.82 * w, 0, -0.90 * w)
            arms[1].eulerAngles = P(-0.82 * w, 0, 0.90 * w)
        }
    case "shock":
        torso?.eulerAngles.x = -0.12 * w
        head.eulerAngles = P(-0.15 * w, 0, 0.04 * sin(t * 22.0) * w)
        if arms.count >= 2 {
            arms[0].eulerAngles = P(-2.28 * w, 0, -0.52 * w)
            arms[1].eulerAngles = P(-2.28 * w, 0, 0.52 * w)
        }
        for e in eyes { e.scale = P(1.18, 1.26, 1) }
    case "think":
        head.eulerAngles = P(0.09 * w, -0.10 * w, -0.13 * w)
        if arms.count >= 2 {
            arms[1].eulerAngles = P(-1.80 * w, 0.40 * w, -0.10 * w)
            arms[0].eulerAngles = P(-0.52 * w, 0, -0.24 * w)
        }
    case "cheer":
        let hop = abs(sin(t * 7.5))
        head.eulerAngles = P(-0.08 * hop * w, 0, 0.06 * sin(t * 7.5) * w)
        if arms.count >= 2 {
            arms[0].eulerAngles = P((-2.38 - 0.24 * hop) * w, 0, -0.44 * w)
            arms[1].eulerAngles = P((-2.38 - 0.24 * hop) * w, 0, 0.44 * w)
        }
        for e in eyes { e.scale = P(1.06, 0.70, 1) }
    default:
        break
    }
}
