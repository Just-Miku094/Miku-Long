using System;
using System.Text;
using System.IO;
using System.Globalization;
using Longlong;

class Probe {
    static int Main(string[] args) {
        Console.OutputEncoding=new UTF8Encoding(false);
        var src=new Source(Source.Home);
        var s=src.Get();
        Console.WriteLine(Json.Dump(s.PublicData()));
        if(s.Id.Length==0) {
            Console.WriteLine("Route available: "+(src.ActiveId()!=null));
            return 1;
        }
        return s.Context<0 ? 2 : 0;
    }
}
