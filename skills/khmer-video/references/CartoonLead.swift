import SceneKit

func softPaint(_ rgb: Int, gloss: CGFloat = 0.025) -> SCNMaterial {
    let m = SCNMaterial()
    m.diffuse.contents = NSColor(srgbRed: CGFloat(rgb>>16)/255, green: CGFloat(rgb>>8 & 255)/255,
                                 blue: CGFloat(rgb & 255)/255, alpha: 1)
    m.lightingModel = .blinn
    m.specular.contents = NSColor(white: gloss, alpha: 1)
    m.shininess = 0.42
    m.isDoubleSided = true
    return m
}

// Attach at eye level. All facial landmarks share the skin surface.
func cartoonLead(_ head: SCNNode, skin: SCNMaterial) -> [SCNNode] {
    typealias P = SCNVector3
    let hair = softPaint(0x261d27, gloss:0.095)
    let lock = softPaint(0x352632, gloss:0.09)
    let dark = softPaint(0x201521), brown = softPaint(0x673822, gloss:0.12)
    let white = softPaint(0xfff4e5), glint = softPaint(0xffffff)
    glint.lightingModel = .constant
    @discardableResult
    func ell(_ parent:SCNNode,_ at:P,_ size:P,_ mat:SCNMaterial,_ tilt:Double=0) -> SCNNode {
        let sphere=SCNSphere(radius:1)
        sphere.segmentCount=48
        sphere.materials=[mat]
        let n=SCNNode(geometry:sphere)
        n.scale=size
        n.position=at
        n.eulerAngles.z=tilt
        parent.addChildNode(n)
        return n
    }
    func sq(_ x:Double)->Double { x*x }
    func width(_ y:Double)->Double {
        0.143 * (1+0.13*tanh(12*(y+0.076))) * sqrt(max(0,1-sq((y-0.012)/0.183)))
    }
    func depth(_ x:Double,_ y:Double,_ front:Double)->Double {
        let cheeks = 0.015*exp(-sq((abs(x)-0.078)/0.043)-sq((y+0.047)/0.035))
        let lids = 0.010*exp(-sq((abs(x)-0.061)/0.039)-sq((y-0.002)/0.028))
        let nose = 0.030*exp(-sq(x/0.021)-sq((y+0.045)/0.019)) + 0.013*exp(-sq(x/0.014)-sq((y+0.022)/0.046))
        let lips = 0.010*exp(-sq(x/0.054)-sq((y+0.092)/0.035))
        let jaw = 0.041*max(0,-y/0.171)
        return jaw + 0.145*front*sqrt(max(0,1-sq((y-0.012)/0.183))) + max(0,front)*(cheeks-lids+nose+lips)
    }
    func surface(_ x:Double,_ y:Double)->Double {
        depth(x,y,sqrt(max(0,1-sq(x/width(y)))))
    }
    func jawHeight(_ y:Double)->Double { y + 0.20 * min(0, y + 0.055) }
    // Derive smooth normals from the sculpt, including the cheeks and nose.
    func point(_ a:Double,_ b:Double)->SIMD3<Double> {
        let y=0.012+0.183*sin(b), x=width(y)*sin(a)
        return SIMD3(x,jawHeight(y),depth(x,y,cos(a)))
    }
    var points=[P](), normals=[P](), indices=[Int32]()
    for j in 0...112 {
        for i in 0..<160 {
            let a=Double(i)*Double.pi/80, b=(Double(j)/112-0.5)*3.141
            let p=point(a,b)
            let da=point(a+0.0001,b)-point(a-0.0001,b)
            let db=point(a,b+0.0001)-point(a,b-0.0001)
            let n=simd_normalize(simd_cross(da,db))
            points.append(P(p.x,p.y,p.z))
            normals.append(P(n.x,n.y,n.z))
            if j<112 {
                let k=Int32(j*160+i), l=Int32(j*160+(i+1)%160)
                indices += [k,l,k+160,l,l+160,k+160]
            }
        }
    }
    let face=SCNGeometry(sources:[SCNGeometrySource(vertices:points),SCNGeometrySource(normals:normals)],
                         elements:[SCNGeometryElement(indices:indices,primitiveType:.triangles)])
    face.materials=[skin]
    head.addChildNode(SCNNode(geometry:face))
    ell(head,P(0,0.068,-0.037),P(0.166,0.143,0.15),hair)
    ell(head,P(-0.021,0.153,0.047),P(0.137,0.059,0.102),hair,0.16)
    ell(head,P(-0.038,0.149,0.081),P(0.111,0.042,0.065),lock,0.23)
    ell(head,P(0.094,0.124,0.042),P(0.059,0.078,0.079),hair,0.49)
    let ear=softPaint(0xc36b4c), lip=softPaint(0x843c34)
    var eyes=[SCNNode]()
    for s in [-1.0,1.0] {
        ell(head,P(s*0.148,-0.033,0),P(0.03,0.044,0.024),skin,-s*0.29)
        ell(head,P(s*0.157,-0.032,0.019),P(0.014,0.027,0.006),ear,-s*0.22)
        ell(head,P(s*0.144,0.069,0.024),P(0.016,0.063,0.052),hair,-s*0.03)
        let eye=SCNNode()
        head.addChildNode(eye)
        eyes.append(eye)
        eye.position=P(s*0.059,-0.004,0.126)
        eye.eulerAngles=P(0,s*0.37,s*0.05)
        ell(eye,P(0,0.003,0),P(0.039,0.028,0.014),dark)
        ell(eye,P(),P(0.039,0.029,0.017),white)
        let iris=ell(eye,P(-s*0.004,0.0035,0.013),P(0.021,0.022,0.008),dark)
        iris.name="iris"
        ell(iris,P(0,-0.08,0.52),P(0.91,0.88,0.63),brown)
        ell(iris,P(0,0.055,0.92),P(0.67,0.72,0.44),dark)
        ell(iris,P(-0.31,0.38,1.33),P(0.205,0.176,0.16),glint)
        ell(iris,P(0.37,-0.34,1.29),P(0.087,0.076,0.12),glint)
        let brow=ell(head,P(s*0.062,0.046,surface(0.062,0.046)+0.002),P(0.039,0.0085,0.008),hair,-s*0.08)
        brow.eulerAngles.y=s*0.40
        ell(head,P(s*0.010,-0.054,surface(0.01,-0.054)),P(0.004,0.0017,0.0018),ear,0.2*s)
    }
    let smile=SCNNode()
    head.addChildNode(smile)
    for i in -25...25 {
        let a=Double(i)/25, x=0.047*a, y = -0.093+0.015*a*a
        ell(smile,P(x,jawHeight(y),surface(x,y)),P(0.0025,0.0026-0.001*a*a,0.0021),lip)
    }
    return eyes
}

// Apply after building the scene, leaving unlit highlights and effects intact.
func cartoonShade(_ material: SCNMaterial) {
    guard material.lightingModel != .constant else { return }
    material.lightingModel = .constant
    material.shaderModifiers = [.fragment: """
    #pragma body
    float3 n = normalize(_surface.normal);
    float d = dot(n, normalize(float3(-0.48,0.64,0.61)));
    float3 shadow = float3(0.68,0.49,0.62);
    float3 tone = mix(shadow,float3(1.0),smoothstep(0.03,0.09,d));
    tone += 0.09*smoothstep(0.78,0.84,d);
    _output.color.rgb *= tone*mix(0.35,1.0,smoothstep(0.09,0.19,abs(n.z)));
    """]
}

// Lively gesture & facial expression helper for any CartoonLead rig:
// styles: "idle", "wave", "point", "explain", "shrug", "shock", "think", "cheer".
func cartoonGesture(torso: SCNNode?, head: SCNNode, eyes: [SCNNode], arms: [SCNNode] = [], style: String, t: Double, weight: Double = 1.0) {
    typealias P = SCNVector3
    let w = max(0.0, min(1.0, weight))
    let breath = sin(t * 2.4), bob = sin(t * 5.2)
    let blinkCycle = t.truncatingRemainder(dividingBy: 3.3)
    let blink: Double = (blinkCycle > 3.12 && blinkCycle < 3.26) ? 0.14 : 1.0
    torso?.eulerAngles.z = 0.025 * sin(t * 1.6) * w
    head.eulerAngles = P(0.03 * breath * w, 0.05 * sin(t * 1.3) * w, 0.04 * sin(t * 1.9) * w)
    for e in eyes { e.scale = P(1, blink, 1) }
    if arms.count >= 2 {
        arms[0].eulerAngles = P(-0.18 + 0.06 * breath, 0, -0.28)
        arms[1].eulerAngles = P(-0.18 - 0.06 * breath, 0, 0.28)
    }
    switch style {
    case "wave":
        torso?.eulerAngles.z = -0.06 * w
        head.eulerAngles = P(-0.04 * w, 0.12 * w, 0.10 * w)
        if arms.count >= 2 { arms[1].eulerAngles = P(-2.50 * w, 0, (0.45 + 0.36 * sin(t * 10.5)) * w) }
    case "point":
        torso?.eulerAngles.y = -0.20 * w
        head.eulerAngles = P(-0.03 * w, 0.18 * w, 0.04 * w)
        if arms.count >= 2 {
            arms[1].eulerAngles = P((-1.42 + 0.08 * bob) * w, -0.24 * w, 0.14 * w)
            arms[0].eulerAngles = P(-0.35 * w, 0, -0.30 * w)
        }
    case "explain":
        let alt = sin(t * 6.4)
        head.eulerAngles = P(0.08 * sin(t * 3.2) * w, 0.14 * sin(t * 1.8) * w, 0.08 * alt * w)
        if arms.count >= 2 {
            arms[0].eulerAngles = P((-0.95 + 0.30 * alt) * w, 0.18 * w, (-0.40 - 0.16 * alt) * w)
            arms[1].eulerAngles = P((-0.95 - 0.30 * alt) * w, -0.18 * w, (0.40 - 0.16 * alt) * w)
        }
    case "shrug":
        head.eulerAngles = P(0.05 * w, 0.18 * sin(t * 2.6) * w, 0.15 * w)
        if arms.count >= 2 {
            arms[0].eulerAngles = P(-0.85 * w, 0, -0.92 * w)
            arms[1].eulerAngles = P(-0.85 * w, 0, 0.92 * w)
        }
    case "shock":
        torso?.eulerAngles.x = -0.12 * w
        head.eulerAngles = P(-0.16 * w, 0, 0.04 * sin(t * 22.0) * w)
        if arms.count >= 2 {
            arms[0].eulerAngles = P(-2.30 * w, 0, -0.55 * w)
            arms[1].eulerAngles = P(-2.30 * w, 0, 0.55 * w)
        }
        for e in eyes { e.scale = P(1.16, 1.24, 1) }
    case "think":
        head.eulerAngles = P(0.10 * w, -0.10 * w, -0.14 * w)
        if arms.count >= 2 {
            arms[1].eulerAngles = P(-1.82 * w, 0.42 * w, -0.10 * w)
            arms[0].eulerAngles = P(-0.55 * w, 0, -0.25 * w)
        }
    case "cheer":
        let hop = abs(sin(t * 7.5))
        head.eulerAngles = P(-0.08 * hop * w, 0, 0.06 * sin(t * 7.5) * w)
        if arms.count >= 2 {
            arms[0].eulerAngles = P((-2.40 - 0.25 * hop) * w, 0, -0.45 * w)
            arms[1].eulerAngles = P((-2.40 - 0.25 * hop) * w, 0, 0.45 * w)
        }
        for e in eyes { e.scale = P(1.05, 0.72, 1) }
    default:
        break
    }
}
