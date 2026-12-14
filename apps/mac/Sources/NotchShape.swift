import SwiftUI

/// Top corners curve outwards into the screen edge; bottom corners are round.
struct NotchShape: Shape {
  var bottom: CGFloat
  var shoulder: CGFloat = 12

  func path(in rect: CGRect) -> Path {
    var path = Path()
    let left = rect.minX + shoulder
    let right = rect.maxX - shoulder
    path.move(to: CGPoint(x: rect.minX, y: rect.minY))
    path.addQuadCurve(
      to: CGPoint(x: left, y: rect.minY + shoulder), control: CGPoint(x: left, y: rect.minY))
    path.addLine(to: CGPoint(x: left, y: rect.maxY - bottom))
    path.addQuadCurve(
      to: CGPoint(x: left + bottom, y: rect.maxY), control: CGPoint(x: left, y: rect.maxY))
    path.addLine(to: CGPoint(x: right - bottom, y: rect.maxY))
    path.addQuadCurve(
      to: CGPoint(x: right, y: rect.maxY - bottom), control: CGPoint(x: right, y: rect.maxY))
    path.addLine(to: CGPoint(x: right, y: rect.minY + shoulder))
    path.addQuadCurve(
      to: CGPoint(x: rect.maxX, y: rect.minY), control: CGPoint(x: right, y: rect.minY))
    path.closeSubpath()
    return path
  }
}
