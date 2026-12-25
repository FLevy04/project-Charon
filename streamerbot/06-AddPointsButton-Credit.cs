// Add Points (button) — manually credit points through Charon Bank (replaces SetYouTubeUserVarById).
using System;
using System.Net.Http;
using System.Text;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;

public class CPHInline
{
    private const string BankBase = "http://localhost:4440";

    public bool Execute()
    {
        string apiKey = CPH.GetGlobalVar<string>("CharonApiKey") ?? "";
        if (string.IsNullOrEmpty(apiKey))
        {
            CPH.LogInfo("[Charon|AddPoints] ERROR: Global variable 'CharonApiKey' is empty.");
            return false;
        }

        if (!args.ContainsKey("pointsToAdd"))
        {
            CPH.SetArgument("invalidAmount", "True");
            return true;
        }

        string pointsToAdd = args["pointsToAdd"].ToString();
        string userName = args.ContainsKey("userName") ? args["userName"].ToString() : "";
        if (string.IsNullOrEmpty(userName))
            userName = args.ContainsKey("userId") ? args["userId"].ToString() : "";

        int amount;
        if (!int.TryParse(pointsToAdd, out amount) || amount <= 0)
        {
            CPH.SetArgument("invalidAmount", "True");
            return true;
        }

        var payload = new { username = userName, amount = amount, reason = "manual" };
        string json = JsonConvert.SerializeObject(payload);

        try
        {
            using (var client = new HttpClient())
            {
                client.DefaultRequestHeaders.Add("X-API-Key", apiKey);
                var content = new StringContent(json, Encoding.UTF8, "application/json");
                HttpResponseMessage resp = client.PostAsync(BankBase + "/api/credit", content)
                                              .GetAwaiter().GetResult();
                string body = resp.Content.ReadAsStringAsync().GetAwaiter().GetResult();
                int status = (int)resp.StatusCode;
                CPH.SetArgument("HttpStatus", status);
                CPH.SetArgument("HttpBody", body);

                if (status == 200)
                {
                    var j = JObject.Parse(body);
                    CPH.SetArgument("points", (int)j["balance"]);
                    CPH.SetArgument("pointsUpdateComplete", "True");
                    return true;
                }
                CPH.SetArgument("invalidAmount", "True");
                return true;
            }
        }
        catch (Exception ex)
        {
            CPH.SetArgument("invalidAmount", "True");
            CPH.LogInfo($"[Charon|AddPoints] ERROR: {ex.Message}");
            return true;
        }
    }
}
