import assert from "node:assert/strict"
import { isPublicPatientRequest } from "../lib/public-routes"

const token = "A".repeat(43)

assert.equal(isPublicPatientRequest(`/paciente/resumen/${token}`, "GET"), true)
assert.equal(isPublicPatientRequest(`/api/paciente/resumen/${token}`, "HEAD"), true)
assert.equal(isPublicPatientRequest(`/paciente/resumen/${"A".repeat(42)}`, "GET"), false)
assert.equal(isPublicPatientRequest(`/paciente/resumen/${"A".repeat(44)}`, "GET"), false)
assert.equal(isPublicPatientRequest(`/paciente/resumen/${token}/extra`, "GET"), false)
assert.equal(isPublicPatientRequest(`/api/paciente/resumen/${token}`, "POST"), false)
assert.equal(isPublicPatientRequest("/api/paciente/acceso", "GET"), false)

console.log("Security boundary tests passed")
