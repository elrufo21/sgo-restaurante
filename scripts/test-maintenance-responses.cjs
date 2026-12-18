const assert = require("node:assert/strict");
const esbuild = require("esbuild");
const vm = require("node:vm");
const axios = require("axios");
const bundle = esbuild.buildSync({entryPoints:["src/shared/helpers/mutationResponse.ts"],bundle:true,platform:"node",format:"cjs",write:false}).outputFiles[0].text;
const moduleContext = {exports:{}};
vm.runInNewContext(bundle,{module:moduleContext,exports:moduleContext.exports});
const {isConfirmedMutation,mutationFailureMessage,mutationRecordId} = moduleContext.exports;
const decode = value => axios.defaults.transformResponse[0].call(axios.defaults,value);
for (const [moduleName, wireResponse] of [
  ["áreas", "true"], ["categorías", "28|COMIDAS"], ["computadoras", "true"],
  ["empleados", "true"], ["proveedores", "12"], ["cuentas de proveedor", "4"],
  ["feriados", "8"], ["usuarios", "7"], ["productos", "31"],
]) assert.equal(isConfirmedMutation(decode(wireResponse)), true, moduleName);
for (const value of [null, false, "false", "error", "existe DNI", "existe RUC", "respuesta inesperada", {isAxiosError:true}, {isAxiosError:true,response:{status:500}}, {ok:false}]) {
  assert.equal(isConfirmedMutation(value), false, String(value));
}
assert.equal(mutationRecordId(decode("12")),12);
assert.equal(mutationRecordId("12"),12);
assert.equal(mutationRecordId({proveedorId:12}),12);
assert.equal(mutationRecordId(true),undefined);
assert.match(mutationFailureMessage({isAxiosError:true}), /Revisa el listado/);
assert.match(mutationFailureMessage({isAxiosError:true,response:{status:500}}), /Revisa el listado/);
assert.match(mutationFailureMessage({isAxiosError:true,response:{status:400}}), /Revisa los datos/);
console.log("Respuestas de guardado de todos los mantenimientos verificadas.");
